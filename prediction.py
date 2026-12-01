"""Inference and action only. Fitted parameters come from the separate model repo.
No pandas/scikit-learn fitting or evaluation in this app.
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
        try: value=float(payload[key])
        except (KeyError,TypeError,ValueError):
            raise ValueError(f'Enter a numeric value for {key}')
        if not math.isfinite(value) or value<0:
            raise ValueError(f'{key} must be a finite, non-negative number')
        values.append(value)
    with MODEL_PATH.open(encoding='utf-8') as f:
        model=json.load(f)
    if model.get('schema_version')!=1 or model.get('feature_order')!=FIELDS:
        raise ValueError('Frozen-model feature order/schema does not match the app')
    means=model['scaler_mean']; scales=model['scaler_scale']; centers=model['centroids_scaled']
    z=[(v-m)/s for v,m,s in zip(values,means,scales)]
    distances=[sum((a-b)**2 for a,b in zip(z,c)) for c in centers]
    cluster=min(range(len(distances)),key=distances.__getitem__)
    name=model['cluster_names'][str(cluster)]
    rule=model['decision_by_cluster'][str(cluster)]
    return {
        'cluster_id':cluster,
        'segment_pattern':name,
        'model_decision':rule,
        'demo_action':('Route around this segment in the simulated demo'
                       if rule=='AVOID at night' else 'No demo detour needed'),
        'data_scope':'Synthetic NYC-like street segments; not real measured NYC safety',
        'disclaimer':'Training values are fabricated. Do not use to decide where to walk.'
    }
