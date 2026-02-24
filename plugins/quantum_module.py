"""Quantum/Relativistic helper utilities.

Provides simple gravitational time dilation computation for a body near a
massive planet like Jupiter compared to Earth standard conditions.  Used by
the UI to display "Gravity Well" effects.
"""
import numpy as np

# Constants
G = 6.67430e-11  # gravitational constant m^3 kg^-1 s^-2
M_JUPITER = 1.898e27  # kg
R_JUPITER = 6.9911e7  # m

class QuantumModule:
    @staticmethod
    def time_dilation_factor(distance_m: float, mass: float = M_JUPITER) -> float:
        """Returns the ratio t_proper / t_far for an object at distance from
        the center of mass in meters.  <1 means time runs slower near the mass.
        """
        # Schwarzschild radius
        rs = 2 * G * mass / (299792458 ** 2)
        return np.sqrt(1 - rs / distance_m)

    @staticmethod
    def jupiter_dilation_at_surface() -> float:
        return QuantumModule.time_dilation_factor(R_JUPITER)


if __name__ == '__main__':
    print(f"Jupiter surface dilation factor: {QuantumModule.jupiter_dilation_at_surface()}")
