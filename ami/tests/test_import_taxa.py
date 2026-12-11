import tempfile
from io import StringIO

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from ami.main.models import Project, TaxaList


class ImportTaxaProjectOptionTest(TestCase):
    """import_taxa --project links the list to the projects without reusing another project's list."""

    def setUp(self):
        self.project_a = Project.objects.create(name="Project A")
        self.project_b = Project.objects.create(name="Project B")
        with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False) as f:
            f.write("species,genus,family\nAus bus,Aus,Aidae\n")
        self.csv_path = f.name

    def _import(self, *args):
        call_command("import_taxa", self.csv_path, "--list", "Test list", *args, stdout=StringIO())

    def test_reuses_a_public_or_own_list_and_links_it(self):
        public = TaxaList.objects.create(name="Test list")
        self._import("--project", str(self.project_a.pk))
        self._import("--project", str(self.project_a.pk), "--project", str(self.project_b.pk))
        self.assertEqual(TaxaList.objects.filter(name="Test list").count(), 1)
        self.assertEqual(set(public.projects.all()), {self.project_a, self.project_b})
        self.assertTrue(public.taxa.filter(name="Aus bus").exists())

    def test_does_not_reuse_a_list_private_to_another_project(self):
        private = TaxaList.objects.create(name="Test list")
        private.projects.add(self.project_a)
        self._import("--project", str(self.project_b.pk))
        self.assertEqual(set(private.projects.all()), {self.project_a})
        new_list = TaxaList.objects.get(name="Test list", projects=self.project_b)
        self.assertNotEqual(new_list.pk, private.pk)

    def test_rejects_unknown_project_and_purge_before_importing(self):
        with self.assertRaises(CommandError):
            self._import("--project", "999999")
        with self.assertRaises(CommandError):
            self._import("--project", str(self.project_a.pk), "--purge")
        self.assertFalse(TaxaList.objects.filter(name="Test list").exists())
