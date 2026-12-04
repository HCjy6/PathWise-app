"""Run with `python -m unittest discover -s tests -v` inside PathWise-app."""
import unittest
from prediction import classify_segment

FIELDS=['night_crimes_per_month','streetlights_per_100m','night_foot_traffic_per_hr',
        'open_businesses_night','dist_to_subway_m']
def payload(xs):return dict(zip(FIELDS,xs))

class V2PredictionTests(unittest.TestCase):
    def test_dark(self):
        result=classify_segment(payload([5.5,1.8,30,0,700]))
        self.assertEqual(result['segment_pattern'],'Dark & high-risk')
        self.assertEqual(result['model_decision'],'AVOID at night')
        self.assertEqual(result['model_version'],'v2-validation-guard')
        self.assertFalse(result['atypical_input'])
    def test_quiet(self):
        self.assertEqual(classify_segment(payload([1.2,3.5,40,1,600]))['segment_pattern'],'Quiet residential')
    def test_busy(self):
        self.assertEqual(classify_segment(payload([2,6,220,8,250]))['segment_pattern'],'Busy & bright')
    def test_atypical(self):
        result=classify_segment(payload([25,0,0,0,2500]))
        self.assertTrue(result['atypical_input'])
        self.assertIn('unvalidated',result['validation_notice'])
    def test_negative_invalid(self):
        with self.assertRaises(ValueError): classify_segment(payload([-1,1,2,0,5]))
    def test_no_endpoint_breakage(self):
        result=classify_segment(payload([5.5,1.8,30,0,700]))
        old_keys={'cluster_id','segment_pattern','model_decision','demo_action','data_scope','disclaimer'}
        self.assertTrue(old_keys.issubset(result))

if __name__=='__main__':unittest.main()
