# Running Antenna locally (Mothbox branch)

Working branch for trying Mothbox features in Antenna. Anything that works here gets split out
into small pull requests against `RolnickLab/antenna` main.

## Once per computer

1. Install Docker Desktop and give it at least 8 GB of memory (Settings → Resources).
   The images take about 10 GB of disk.
2. Let the browser and the containers share the same image URLs:

   ```sh
   echo '127.0.0.1 minio django local-files' | sudo tee -a /etc/hosts
   ```

## Every day

```sh
mothbox/antenna-local.sh up        # start (first run builds images, about 2 minutes)
mothbox/antenna-local.sh open      # http://localhost:4000, sign in as antenna@insectai.org / localadmin
mothbox/antenna-local.sh down      # stop; projects and data are kept
```

`status` and `logs [service]` help when something looks wrong.

## Using Mothbox photo folders without uploading

```sh
mothbox/antenna-local.sh photos ~/Mothbox/datasets
```

This serves the folder read-only as S3 (rclone, the same approach as Antenna's
`feat/local-files-gateway` branch) and prints the storage-source settings to enter in Antenna.
Each sub-folder becomes a bucket, so its name may only use letters, digits, `.`, `_` and `-`.
Point each deployment at a device folder inside the bucket and use **Sync captures**; night
folders below it are picked up automatically, and timestamps come from Mothbox filenames.

Set the project's session gap above 121 minutes. The default Mothbox schedule pauses from
23:59 to 02:00, which splits one night into two sessions at Antenna's 120-minute default.

## Importing a Mothbot Classify dataset (detections and identifications)

1. In Classify, use **Export zip for a collaborator…** with **Include original full-size source
   images** on, and unzip it inside the folder you serve with `photos`.
2. `mothbox/antenna-local.sh photos <that folder>`, then in Antenna: create a project, set its
   session gap above 121 minutes, add the storage source, create a station pointing at the
   device folder, and **Sync captures**.
3. `mothbox/antenna-local.sh import <unzipped package folder> <project id>`

The import matches photos to captures by file name. Machine detections and identifications
are saved as results of a "Mothbox import" pipeline (one occurrence per detection, upright
boxes). Each person's determination becomes an identification by the importing user, naming
the original person in the comment; Non-Target becomes the taxon "Non-Target". Running it
again doesn't duplicate anything.

Boxes are imported whole, even where an oriented box sticks out past the photo's edge (as in
Mothbot Process, which fills the outside of such a patch with black). A detection that only has
the detector's placeholder label (`creature`, not identified yet) is imported without an
identification rather than as a taxon called "creature".
