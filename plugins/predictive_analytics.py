"""Predictive analytics utilities.

Contains a simple RandomForest regressor that uses the past week of
NOAA KP-index history to predict the next 24h of KP values.  Longer-term
models (Kepler/PINN) can be plugged in later.
"""

import numpy as np
from typing import Tuple, Optional
from sklearn.ensemble import RandomForestRegressor
import pandas as pd

class PredictiveAnalytics:
    def __init__(self):
        # we will lazily initialize the model when training is called
        self.model: Optional[RandomForestRegressor] = None

    def train_from_dataframe(self, df: pd.DataFrame):
        """Train the regressor on a DataFrame with columns ['timestamp','kp'].
        Expects at least 7*24 rows (hourly KP) to build features.
        """
        # build feature matrix: rolling 168-hour window predicting next 24h mean
        if df.shape[0] < 168 + 24:
            raise ValueError("not enough data to train")
        df = df.sort_values('timestamp')
        features = []
        targets = []
        vals = df['kp'].values
        for i in range(168, len(vals) - 24):
            features.append(vals[i-168:i])
            targets.append(np.mean(vals[i:i+24]))
        X = np.vstack(features)
        y = np.array(targets)
        self.model = RandomForestRegressor(n_estimators=100)
        self.model.fit(X, y)
        return self.model

    def forecast(self, recent_kp: np.ndarray) -> float:
        """Given array of length 168 (last 7 days hourly), predict next day mean."""
        if self.model is None:
            raise RuntimeError("model has not been trained")
        recent_kp = recent_kp.reshape(1, -1)
        return float(self.model.predict(recent_kp)[0])

    def save_model(self, path: str):
        import joblib
        if self.model:
            joblib.dump(self.model, path)

    def load_model(self, path: str):
        import joblib
        self.model = joblib.load(path)

