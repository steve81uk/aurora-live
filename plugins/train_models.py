"""Training utilities for Kepler and PINN models."""
import pandas as pd
import torch
from plugins.kepler_model import train_kepler
from plugins.predictive_analytics import PredictiveAnalytics

if __name__ == '__main__':
    # train Kepler regressor using JPL longterm data if available
    try:
        df = pd.read_parquet('public/longterm_orbits.parquet')
        # assume columns semi_major_axis, period exist or compute from vectors
        model = train_kepler(df[['semi_major_axis','period']])
        torch.save(model.state_dict(), 'models/kepler.pth')
        print('trained kepler model')
    except Exception as e:
        print('kepler training skipped', e)

    # train KP predictor using NOAA KP history
    try:
        kp_df = pd.read_parquet('public/kp_history.parquet')
        pa = PredictiveAnalytics()
        pa.train_from_dataframe(kp_df)
        pa.save_model('models/kp_rf.joblib')
        print('trained KP random forest')
    except Exception as e:
        print('KP training skipped', e)
