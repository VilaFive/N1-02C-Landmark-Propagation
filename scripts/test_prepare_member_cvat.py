import unittest
import xml.etree.ElementTree as ET
from scripts.prepare_member_cvat import GROUPS,taxonomy

class MemberTaxonomyTest(unittest.TestCase):
    def test_ids_edges_and_direction(self):
        ids=[]
        for group,label in zip(GROUPS,taxonomy()):
            name,start,n,closed=group
            self.assertEqual(label["name"],name)
            root=ET.fromstring("<svg>"+label["svg"]+"</svg>")
            nodes=root.findall("circle")
            self.assertEqual(len(nodes),n)
            self.assertEqual(len(root.findall("line")),n if closed else n-1)
            ids.extend(int(c.attrib["data-label-name"]) for c in nodes)
            if name=="songmui":
                self.assertLess(float(nodes[0].attrib["cy"]),float(nodes[-1].attrib["cy"]))
            else:
                self.assertGreater(float(nodes[0].attrib["cx"]),float(nodes[n//2 if closed else n-1].attrib["cx"]))
                if closed:
                    self.assertLess(float(nodes[1].attrib["cy"]),float(nodes[0].attrib["cy"]))
        self.assertEqual(ids,list(range(50)))

if __name__=="__main__":
    unittest.main()
