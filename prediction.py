"""PathWise V2 frozen inference; NO training or evaluation in this app.

The model repository exports fitted_model_v2.json. Copy it to
PathWise-app/fitted_model.json after checking the metrics and schema.
"""
import json
import math
from pathlib import Path

MODEL_PATH=Path(__file__).with_name('fitted_model.json')
FIELDS=['night_crimes_per_month','streetlights_per_100m','night_foot_traffic_per_hr',
        'open_businesses_night','dist_to_subway_m']


def classify_segment(payload):
    values=[]
    for key in FIELDS:
        try:
            value=float(payload[key])
        except (KeyError,TypeError,ValueError):
            raise ValueError(f'Enter a numeric value for {key}')
        if not math.isfinite(value) or value < 0:
            raise ValueError(f'{key} must be a finite, non-negative number')
        values.append(value)

    with MODEL_PATH.open(encoding='utf-8') as f:
        model=json.load(f)
    if model.get('schema_version') != 2 or model.get('feature_order') != FIELDS:
        raise ValueError('V2 frozen model schema/feature order does not match app')

    means=model['scaler_mean']
    scales=model['scaler_scale']
    centers=model['centroids_scaled']
    if any(s <= 0 for s in scales):
        raise ValueError('Invalid fitted scaler in artifact')
    z=[(v-m)/s for v,m,s in zip(values,means,scales)]
    distances=[sum((a-b)**2 for a,b in zip(z,c)) for c in centers]
    cluster=min(range(len(distances)),key=distances.__getitem__)
    distance=math.sqrt(distances[cluster])
    threshold=float(model['validation']['distance_threshold'])
    atypical=distance>threshold
    name=model['cluster_names'][str(cluster)]
    rule=model['decision_by_cluster'][str(cluster)]

    return {
        # Stable V1 contract (frontends that use the old keys keep working).
        'cluster_id':cluster,
        'segment_pattern':name,
        'model_decision':rule,
        'demo_action':('Route around this segment in the simulated demo'
                       if rule=='AVOID at night' else 'No demo detour needed'),
        'data_scope':'SYNTHETIC NYC-like street segments; not real measured NYC safety',
        'disclaimer':'Fabricated inputs and training data. Do not use this to decide where to walk.',
        # Additional V2 validation: not a probability of risk/confidence.
        'model_version':model['model_version'],
        'validation_status':'Atypical synthetic input' if atypical else 'Within calibrated synthetic range',
        'atypical_input':atypical,
        'centroid_distance':round(distance,3),
        'validation_notice':(
             'This example is unlike most training segments. Treat the model rule as unvalidated.'
             if atypical else
             'Input is similar to the synthetic training distribution; this is not proof of safety.'),
    }
