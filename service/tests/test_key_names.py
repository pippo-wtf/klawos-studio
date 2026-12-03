"""Per-layer key names are Mac-only labels: portable in projects, never part of the keyboard state."""
import copy,json,tempfile,unittest
from pathlib import Path
from klawos_device.app_service import handle,from_wire
from klawos_device.model import parse_snapshot,canonical_revision

ROOT=Path(__file__).resolve().parents[2]
NAMES={'0':{'key:2:1':'Claude','encoder:0:ccw':'Volume down','encoder:0:cw':'Volume up','key:0:3':'Mute'},'3':{'key:2:1':'Brush'}}

class KeyNameTests(unittest.TestCase):
    def setUp(self):
        snapshot=parse_snapshot((ROOT/'tests/fixtures/baseline.vil').read_bytes())
        snapshot.capabilities=json.loads((ROOT/'tests/fixtures/capabilities.json').read_text())
        snapshot.capabilities['macro_bytes']=2845
        self.payload={'base':snapshot.to_wire(),'hardware':snapshot.to_wire()['hardware'],
                      'lighting':snapshot.lighting,'profiles':{},
                      'projectDocument':{'metadata':{'keyNames':copy.deepcopy(NAMES)}}}
        self.directory=tempfile.TemporaryDirectory();self.addCleanup(self.directory.cleanup)
        self.store=Path(self.directory.name)

    def export_import(self,payload):
        exported=handle({'operation':'export','payload':payload},'/nonexistent',self.store)
        return handle({'operation':'import','payload':{'base':self.payload['base'],'document':exported['document']}},'/nonexistent',self.store)

    def test_key_names_survive_reopen_export_and_import(self):
        handle({'operation':'saveDraft','payload':self.payload},'/nonexistent',self.store)
        loaded=handle({'operation':'loadDraft'},'/nonexistent',self.store)
        self.assertEqual(self.export_import(loaded)['projectDocument']['metadata']['keyNames'],NAMES)

    def test_empty_key_names_are_valid_so_clearing_the_last_name_can_sync(self):
        payload=copy.deepcopy(self.payload);payload['projectDocument']['metadata']['keyNames']={}
        handle({'operation':'saveDraft','payload':payload},'/nonexistent',self.store)
        self.assertEqual(handle({'operation':'loadDraft'},'/nonexistent',self.store)['projectDocument']['metadata']['keyNames'],{})

    def test_key_names_never_change_the_keyboard_revision(self):
        imported=self.export_import(self.payload)
        base=from_wire(self.payload['base']);desired=copy.deepcopy(base)
        desired.hardware=imported['hardware'];desired.lighting=imported['lighting']
        self.assertEqual(canonical_revision(desired),canonical_revision(base))
        self.assertEqual(imported['hardware'],self.payload['hardware'])

    def test_a_24_character_name_is_accepted(self):
        payload=copy.deepcopy(self.payload);payload['projectDocument']['metadata']['keyNames']={'5':{'key:3:3':'B'*24}}
        handle({'operation':'saveDraft','payload':payload},'/nonexistent',self.store)

    def test_invalid_key_names_are_rejected_everywhere(self):
        handle({'operation':'saveDraft','payload':self.payload},'/nonexistent',self.store)
        original=(self.store/'draft.json').read_bytes()
        valid=json.loads(handle({'operation':'export','payload':self.payload},'/nonexistent',self.store)['document'])
        for invalid in [['Claude'],'Claude',{'x':{'key:0:0':'A'}},{'0':['A']},
                        {'0':{'key:0:0':'A'*25}},{'0':{'key:0:0':'A\0B'}},{'0':{'key:0:0':'   '}},
                        {'0':{'key:0:0':42}},{'0':{'mouse:1':'A'}},{str(i):{} for i in range(17)}]:
            with self.subTest(names=repr(invalid)):
                bad=copy.deepcopy(self.payload);bad['projectDocument']['metadata']['keyNames']=invalid
                with self.assertRaisesRegex(ValueError,'key names'):
                    handle({'operation':'saveDraft','payload':bad},'/nonexistent',self.store)
                self.assertEqual((self.store/'draft.json').read_bytes(),original)
                with self.assertRaisesRegex(ValueError,'key names'):
                    handle({'operation':'export','payload':bad},'/nonexistent',self.store)
                document=copy.deepcopy(valid);document['metadata']['keyNames']=invalid
                with self.assertRaisesRegex(ValueError,'key names'):
                    handle({'operation':'import','payload':{'base':self.payload['base'],'document':json.dumps(document)}},'/nonexistent',self.store)

if __name__=='__main__':unittest.main()
