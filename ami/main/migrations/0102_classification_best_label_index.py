from django.contrib.postgres.operations import AddIndexConcurrently
from django.db import migrations, models


class Migration(migrations.Migration):
    """Index each detection's classifications in best-label order, with the taxon included.

    The occurrence list computes label agreement live from each detection's best classification, and
    this index answers that with an index-only scan. Built CONCURRENTLY on this large table, which needs
    a non-atomic migration; see 0093 for why the statement timeout is cleared and restored around the build.
    """

    atomic = False

    dependencies = [
        ("main", "0101_detection_next_detection_constraints"),
    ]

    operations = [
        migrations.RunSQL(
            sql="SET statement_timeout = 0;",
            reverse_sql=migrations.RunSQL.noop,
        ),
        AddIndexConcurrently(
            model_name="classification",
            index=models.Index(
                models.F("detection"),
                models.F("terminal").desc(),
                models.F("score").desc(nulls_last=True),
                models.F("created_at").desc(),
                models.F("id").desc(),
                include=["taxon"],
                name="cls_best_label_idx",
            ),
        ),
        migrations.RunSQL(
            sql="RESET statement_timeout;",
            reverse_sql=migrations.RunSQL.noop,
        ),
    ]
