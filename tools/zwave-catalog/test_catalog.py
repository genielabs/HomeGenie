import unittest
import xml.etree.ElementTree as ET

from catalog import record


class CatalogTest(unittest.TestCase):
    def setUp(self):
        self.profile = {
            "manufacturer": "A & B", "label": "Device", "description": "Pot & switch",
            "firmwareVersion": {"min": "0.0", "max": "255.255"},
            "paramInformation": [{"#": "9", "label": "Delay", "valueSize": 1, "minValue": 0, "maxValue": 60}],
            "associations": {"1": {"label": "Lifeline", "maxNodes": 4}},
        }

    def build(self, *others):
        return ET.fromstring(record("0001:0002:0003", [self.profile, *others]))

    def test_whole_byte_and_root_association(self):
        node = self.build()
        self.assertEqual(node.findtext("deviceDescription/brandName"), "A & B")
        self.assertEqual(node.find(".//configParam/value").get("to"), "3c")
        self.assertEqual(node.find(".//assocGroup").get("maxNodes"), "4")

    def test_conflicting_firmware(self):
        other = dict(self.profile, associations={}, paramInformation=[])
        node = self.build(other)
        self.assertIsNone(node.find("assocGroups"))
        self.assertIsNone(node.find("configParams"))

    def test_limited_firmware_and_endpoint_only(self):
        self.profile["firmwareVersion"]["min"] = "2.0"
        self.assertIsNone(self.build().find("configParams"))
        self.profile["endpoints"] = {"1": {"associations": self.profile.pop("associations")}}
        self.profile["firmwareVersion"]["min"] = "0.0"
        self.assertIsNone(self.build().find("assocGroups"))

    def test_skip_nonrepresentable_parameters(self):
        params = self.profile["paramInformation"]
        for changes in ({"#": "9[0x01]"}, {"$if": "firmwareVersion > 2"}, {"readOnly": True},
                        {"writeOnly": True}, {"valueSize": 2}, {"minValue": -3}):
            with self.subTest(changes=changes):
                self.profile["paramInformation"] = [dict(params[0], **changes)]
                self.assertIsNone(self.build().find("configParams"))


if __name__ == "__main__":
    unittest.main()
