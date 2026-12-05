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


class AddressSearchTests(unittest.TestCase):
    def setUp(self):
        app = Flask(__name__)
        app.register_blueprint(walking_routes_bp)
        self.client = app.test_client()

    def test_rejects_empty_or_too_short_query(self):
        self.assertEqual(self.client.get('/api/geocode?q=').status_code, 400)
        self.assertEqual(self.client.get('/api/geocode?q=NY').status_code, 400)

    def test_missing_api_key(self):
        with patch.dict(os.environ, {'ORS_API_KEY': ''}):
            response = self.client.get('/api/geocode?q=Union%20Square')
        self.assertEqual(response.status_code, 503)

    def test_address_search_returns_choices_without_exposing_key(self):
        fake = {'features': [
            {'type':'Feature', 'geometry':{'type':'Point', 'coordinates':[-73.9903, 40.7359]},
             'properties': {'label': 'Union Square, Manhattan, NY, USA'}},
            {'type':'Feature', 'geometry':{'type':'Point', 'coordinates':[-123.1, 40.1]},
             'properties': {'label': 'Another Union Square'}},
        ]}
        with patch.dict(os.environ, {'ORS_API_KEY': 'private-test-key'}):
            with patch('walking_routes.urlopen', return_value=io.BytesIO(json.dumps(fake).encode())) as mocked:
                response = self.client.get('/api/geocode?q=Union%20Square')
        self.assertEqual(response.status_code, 200)
        places = response.get_json()['matches']
        self.assertEqual(places[0]['coordinates'], [-73.9903, 40.7359])
        self.assertEqual(len(places), 2)
        self.assertNotIn('private-test-key', response.get_data(as_text=True))
        req = mocked.call_args.args[0]
        self.assertIn('/pelias/v1/search?', req.full_url)
        self.assertIn('text=Union+Square', req.full_url)
        self.assertEqual(req.get_header('Authorization'), 'private-test-key')

    def test_ignores_invalid_provider_geometries(self):
        fake = {'features': [
            {'geometry':{'type':'Point', 'coordinates':[1000, 0]}, 'properties':{'label':'Invalid'}},
            {'geometry':{'type':'LineString','coordinates':[]}, 'properties':{'label':'Not a point'}},
        ]}
        with patch.dict(os.environ, {'ORS_API_KEY': 'private-test-key'}):
            with patch('walking_routes.urlopen', return_value=io.BytesIO(json.dumps(fake).encode())):
                response = self.client.get('/api/geocode?q=Washington')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()['matches'], [])


if __name__ == '__main__':
    unittest.main()
