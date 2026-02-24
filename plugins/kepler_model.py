"""Kepler / N-body training utilities.

Uses PyTorch to fit a simple regressor that learns the relation between
semi-major axis and orbital period (Kepler's third law) and can be extended
for N-body training.
"""
import torch
import torch.nn as nn
import pandas as pd

class KeplerRegressor(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(1, 16),
            nn.ReLU(),
            nn.Linear(16, 16),
            nn.ReLU(),
            nn.Linear(16, 1)
        )
    def forward(self, x):
        return self.net(x)


def train_kepler(data_df: pd.DataFrame, epochs: int = 500, lr: float = 1e-3):
    # data_df should have columns ['semi_major_axis', 'period']
    model = KeplerRegressor()
    optimizer = torch.optim.Adam(model.parameters(), lr=lr)
    loss_fn = nn.MSELoss()

    x = torch.tensor(data_df['semi_major_axis'].values, dtype=torch.float32).unsqueeze(1)
    y = torch.tensor(data_df['period'].values, dtype=torch.float32).unsqueeze(1)

    for epoch in range(epochs):
        optimizer.zero_grad()
        pred = model(x)
        loss = loss_fn(pred, y)
        loss.backward()
        optimizer.step()
        if epoch % 50 == 0:
            print(f"epoch {epoch} loss {loss.item():.6f}")
    return model
