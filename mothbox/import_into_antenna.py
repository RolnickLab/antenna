"""Load a Mothbox import file (from package_to_antenna.py) into an Antenna project.

Run inside the django container (antenna-local.sh import does this):

    IMPORT_FILE=/tmp/antenna-import.json PROJECT_ID=1 python manage.py shell < mothbox/import_into_antenna.py

- Photos are matched to the project's captures by file name, so sync the captures first.
- Machine detections and identifications go in through Antenna's own save_results, as if
  a processing service had returned them, under a "Mothbox import" pipeline. Each gets
  an occurrence (one per detection).
- A person's determination becomes an Antenna identification by the importing user
  (ANTENNA_USER, default antenna@insectai.org), with the original person named in the
  comment. Non-Target becomes the taxon "Non-Target".
- Running it again adds nothing twice: Antenna reuses existing detections, and an
  identical identification is skipped.
"""

import datetime
import json
import os
from collections import defaultdict

from django.contrib.auth import get_user_model
from django.utils.text import slugify

from ami.main.models import Detection, Identification, Project, SourceImage, Taxon
from ami.main.models_future.enums import TaxonRank
from ami.ml.models import Algorithm, Pipeline
from ami.ml.models.algorithm import AlgorithmCategoryMap
from ami.ml.models.pipeline import save_results
from ami.ml.schemas import (
    AlgorithmReference,
    BoundingBox,
    ClassificationResponse,
    DetectionResponse,
    PipelineResultsResponse,
    SourceImageResponse,
)

PIPELINE_SLUG = "mothbox-import"
DETECTOR_KEY = "mothbox-import-detector"
BATCH_PHOTOS = 200


def rank_of(value):
    value = (value or "UNKNOWN").upper()
    return value if value in TaxonRank.__members__ else "UNKNOWN"


def taxon_for(name, rank, cache):
    if name not in cache:
        taxon = Taxon.objects.filter(name=name).first()
        if not taxon:
            taxon = Taxon.objects.create(name=name, rank=rank_of(rank))
        cache[name] = taxon
    return cache[name]


def run():
    data = json.load(open(os.environ["IMPORT_FILE"], encoding="utf-8"))
    project = Project.objects.get(pk=int(os.environ["PROJECT_ID"]))
    user = get_user_model().objects.get(email=os.environ.get("ANTENNA_USER", "antenna@insectai.org"))
    now = datetime.datetime.now(datetime.timezone.utc)

    # Captures by file name.
    by_name = defaultdict(list)
    for image in SourceImage.objects.filter(deployment__project=project).only("pk", "path"):
        by_name[os.path.basename(image.path or "")].append(image)
    photos = []
    unmatched = 0
    for photo in data["photos"]:
        images = by_name.get(photo["fileName"], [])
        if len(images) != 1:
            unmatched += 1
            continue
        photos.append((images[0], photo["detections"]))
    print(f"{len(photos)} photos matched to captures; {unmatched} not found (or found more than once).")
    if not photos:
        print("Nothing to import. Sync the station's captures first.")
        return

    # Taxa, algorithms and their category maps.
    taxa = {}
    labels_by_algorithm = defaultdict(dict)
    for _, detections in photos:
        for det in detections:
            if det.get("machine"):
                m = det["machine"]
                taxon_for(m["taxon"], m["rank"], taxa)
                labels_by_algorithm[m["algorithm"]][m["taxon"]] = rank_of(m["rank"])
            if det.get("human"):
                taxon_for(det["human"]["taxon"], det["human"]["rank"], taxa)

    detector, _ = Algorithm.objects.get_or_create(
        key=DETECTOR_KEY, defaults={"name": "Mothbot detection (imported)", "task_type": "detection"}
    )
    algorithms = {}
    for name, labels in labels_by_algorithm.items():
        algo, _ = Algorithm.objects.get_or_create(
            key=slugify(f"mothbox-import-{name}")[:255], defaults={"name": f"{name} (imported from Mothbot)", "task_type": "classification"}
        )
        ordered = sorted(labels)
        if not algo.category_map or list(algo.category_map.labels or []) != ordered:
            algo.category_map = AlgorithmCategoryMap.objects.create(
                version="mothbox-import",
                labels=ordered,
                data=[{"index": i, "label": label, "taxon_rank": labels[label]} for i, label in enumerate(ordered)],
                description=f"Labels used by {name} in a Mothbot Classify package",
            )
            algo.save()
        algorithms[name] = (algo, ordered)

    pipeline, _ = Pipeline.objects.get_or_create(slug=PIPELINE_SLUG, defaults={"name": "Mothbox import"})
    pipeline.algorithms.set([detector, *(a for a, _ in algorithms.values())])
    pipeline.projects.add(project)

    detector_ref = AlgorithmReference(name=detector.name, key=detector.key)
    humans_by_box = {}
    saved_detections = 0
    for start in range(0, len(photos), BATCH_PHOTOS):
        batch = photos[start : start + BATCH_PHOTOS]
        responses = []
        for image, detections in batch:
            for det in detections:
                classifications = []
                if det.get("machine"):
                    m = det["machine"]
                    algo, ordered = algorithms[m["algorithm"]]
                    scores = [0.0] * len(ordered)
                    scores[ordered.index(m["taxon"])] = float(m["score"] if m["score"] is not None else 1.0)
                    classifications.append(
                        ClassificationResponse(
                            classification=m["taxon"],
                            labels=ordered,
                            scores=scores,
                            algorithm=AlgorithmReference(name=algo.name, key=algo.key),
                            terminal=True,
                            timestamp=now,
                        )
                    )
                x1, y1, x2, y2 = det["bbox"]
                responses.append(
                    DetectionResponse(
                        source_image_id=str(image.pk),
                        bbox=BoundingBox(x1=x1, y1=y1, x2=x2, y2=y2),
                        algorithm=detector_ref,
                        timestamp=now,
                        classifications=classifications,
                    )
                )
                if det.get("human"):
                    humans_by_box[(image.pk, round(x1), round(y1), round(x2), round(y2))] = det["human"]
        result = save_results(
            results=PipelineResultsResponse(
                pipeline=PIPELINE_SLUG,
                total_time=0,
                source_images=[SourceImageResponse(id=str(image.pk), url=image.path or "") for image, _ in batch],
                detections=responses,
            ),
            return_created=True,
        )
        saved_detections += len(result.detections) if result else 0

        # A person's determination, on the occurrence Antenna made for that detection
        # (read back from the database, so occurrence ids are certain).
        saved = Detection.objects.filter(
            source_image_id__in=[image.pk for image, _ in batch], detection_algorithm=detector
        ).values_list("source_image_id", "bbox", "occurrence_id")
        for source_image_id, box, occurrence_id in saved:
            if not box or len(box) != 4 or not occurrence_id:
                continue
            human = humans_by_box.get((source_image_id, *(round(v) for v in box)))
            if not human:
                continue
            taxon = taxa[human["taxon"]]
            comment = f"Imported from Mothbot Classify; identified by {human['who']}"
            if human.get("note"):
                comment += f" ({human['note']})"
            if Identification.objects.filter(occurrence_id=occurrence_id, taxon=taxon, user=user, withdrawn=False).exists():
                continue
            Identification(occurrence_id=occurrence_id, taxon=taxon, user=user, comment=comment).save()
        print(f"  {min(start + BATCH_PHOTOS, len(photos))}/{len(photos)} photos saved")

    n_human = Identification.objects.filter(occurrence__project=project, comment__startswith="Imported from Mothbot").count()
    print(f"Done: {saved_detections} detections saved; {n_human} imported human identifications in the project.")


run()
