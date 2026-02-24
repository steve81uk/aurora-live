"""Physics-Informed Neural Network (PINN) for gravitational time dilation.

Model predicts normalized dilated time factor while being constrained by
General Relativity:

    t' = t * sqrt(1 - 2GM/(r c^2))

The physics term is applied as an additional loss penalty.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np


# Physical constants
G = 6.67430e-11
C = 299_792_458.0
M_EARTH = 5.972e24


def make_dataset(samples: int = 2048):
    """Create synthetic radius/time samples around Earth."""
    # Radius from 1 Earth radius to GEO scale (~42,164 km)
    earth_radius = 6_371_000.0
    r = np.random.uniform(earth_radius, 42_164_000.0, size=(samples, 1)).astype(np.float32)
    t = np.random.uniform(1.0, 10_000.0, size=(samples, 1)).astype(np.float32)  # seconds

    factor = np.sqrt(np.maximum(1e-12, 1.0 - (2.0 * G * M_EARTH) / (r * C**2)))
    t_dilated = t * factor

    x = np.concatenate([r, t], axis=1)
    y = t_dilated.astype(np.float32)
    return x, y


def run_training():
    try:
        import tensorflow as tf
    except Exception as exc:  # pragma: no cover
        raise RuntimeError(
            "TensorFlow is required for PINN training. Install with: pip install tensorflow"
        ) from exc

    x_train, y_train = make_dataset(samples=4096)

    model = tf.keras.Sequential(
        [
            tf.keras.layers.Input(shape=(2,)),
            tf.keras.layers.Dense(64, activation="tanh"),
            tf.keras.layers.Dense(64, activation="tanh"),
            tf.keras.layers.Dense(1),
        ]
    )

    optimizer = tf.keras.optimizers.Adam(learning_rate=1e-3)

    x_tensor = tf.convert_to_tensor(x_train, dtype=tf.float32)
    y_tensor = tf.convert_to_tensor(y_train, dtype=tf.float32)

    # Normalize inputs for stable training
    r_mean, r_std = float(np.mean(x_train[:, 0])), float(np.std(x_train[:, 0]))
    t_mean, t_std = float(np.mean(x_train[:, 1])), float(np.std(x_train[:, 1]))

    def normalize(x):
        r = (x[:, 0:1] - r_mean) / (r_std + 1e-9)
        t = (x[:, 1:2] - t_mean) / (t_std + 1e-9)
        return tf.concat([r, t], axis=1)

    physics_weight = 0.7
    data_weight = 0.3

    @tf.function
    def train_step():
        with tf.GradientTape() as tape:
            x_norm = normalize(x_tensor)
            pred = model(x_norm, training=True)

            # Data loss
            data_loss = tf.reduce_mean(tf.square(pred - y_tensor))

            # Physics loss from time-dilation equation
            r = x_tensor[:, 0:1]
            t = x_tensor[:, 1:2]
            rhs = t * tf.sqrt(tf.maximum(1e-12, 1.0 - (2.0 * G * M_EARTH) / (r * C**2)))
            physics_loss = tf.reduce_mean(tf.square(pred - rhs))

            total_loss = data_weight * data_loss + physics_weight * physics_loss

        grads = tape.gradient(total_loss, model.trainable_variables)
        optimizer.apply_gradients(zip(grads, model.trainable_variables))
        return total_loss, data_loss, physics_loss

    epochs = 500
    for epoch in range(epochs):
        total, data_l, physics_l = train_step()
        if epoch % 50 == 0:
            print(
                f"epoch={epoch:04d} total={float(total):.6f} "
                f"data={float(data_l):.6f} physics={float(physics_l):.6f}"
            )

    output_dir = Path(__file__).resolve().parent / "models"
    output_dir.mkdir(parents=True, exist_ok=True)

    model_path = output_dir / "time_dilation_pinn.keras"
    model.save(model_path)

    metadata = {
        "model": "time_dilation_pinn",
        "formula": "t' = t * sqrt(1 - (2GM)/(r c^2))",
        "constants": {"G": G, "c": C, "M_earth": M_EARTH},
        "weights": {"data": data_weight, "physics": physics_weight},
        "normalization": {"r_mean": r_mean, "r_std": r_std, "t_mean": t_mean, "t_std": t_std},
        "saved_model": str(model_path.name),
    }

    with open(output_dir / "time_dilation_pinn_metadata.json", "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    print(f"✅ PINN model saved to {model_path}")


if __name__ == "__main__":
    run_training()
