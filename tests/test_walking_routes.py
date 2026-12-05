import io
import json
import os
import unittest
from unittest.mock import patch

from flask import Flask
from walking_routes import walking_routes_bp


class WalkingRouteTests(unittest.TestCase):
    def setUp(self):
        app = Flask(__name__)
        app.register_blueprint(walking_routes_bp)
        self.client = app.test_client()
        self.request = {'start': [-73.9973, 40.7308], 'end': [-73.9855, 40.7358]}

    def test_invalid_coordinate_input(self):
        response = self.client.post('/api/walking-route', json={'start': [999, 2], 'end': [1, 2]})
        self.assertEqual(response.status_code, 400)

    def test_missing_key(self):
        with patch.dict(os.environ, {'ORS_API_KEY': ''}):
            response = self.client.post('/api/walking-route', json=self.request)
        self.assertEqual(response.status_code, 503)

    def test_success_proxies_only_first_feature_and_key_stays_private(self):
        feature = {
            'type': 'Feature',
            'properties': {'summary': {'distance': 1200, 'duration': 900}},
            'geometry': {'type': 'LineString', 'coordinates': [[-73.9973, 40.7308], [-73.9855, 40.7358]]},
        }
        fake_body = io.BytesIO(json.dumps({'type': 'FeatureCollection', 'features': [feature]}).encode())
        with patch.dict(os.environ, {'ORS_API_KEY': 'secret-test-key'}):
            with patch('walking_routes.urlopen', return_value=fake_body) as mock_urlopen:
                response = self.client.post('/api/walking-route', json=self.request)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()['features'][0]['properties']['summary']['distance'], 1200)
        self.assertNotIn('secret-test-key', response.get_data(as_text=True))
        outbound = mock_urlopen.call_args.args[0]
        self.assertEqual(outbound.get_method(), 'POST')
        self.assertEqual(outbound.get_header('Authorization'), 'secret-test-key')
        self.assertEqual(json.loads(outbound.data)['coordinates'], [self.request['start'], self.request['end']])


if __name__ == '__main__':
    unittest.main()
