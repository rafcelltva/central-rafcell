import importlib.util
from pathlib import Path
import unittest

path = Path(__file__).resolve().parents[1] / "scripts" / "update_device_catalog.py"
spec = importlib.util.spec_from_file_location("catalog", path)
catalog = importlib.util.module_from_spec(spec)
spec.loader.exec_module(catalog)

class CatalogMergeTest(unittest.TestCase):
    def test_preserves_models_and_codes_missing_from_feed(self):
        groups = {"samsung": {"Galaxy A16": {"SM-A165F"}}}
        catalog.merge_previous(groups, {"samsung": [
            ["galaxy a16", ["SM-A165M"]], ["Galaxy A17", ["SM-A176B"]]
        ]})
        self.assertEqual(groups["samsung"]["Galaxy A16"], {"SM-A165F", "SM-A165M"})
        self.assertEqual(groups["samsung"]["Galaxy A17"], {"SM-A176B"})

    def test_rejects_damaged_previous_data(self):
        with self.assertRaises(ValueError):
            catalog.merge_previous({}, {"samsung": [["Galaxy A16", "not a list"]]})

if __name__ == "__main__":
    unittest.main()
