"""Simple 3-body gravitational solver (Sun-Earth-Jupiter) using scipy.integrate."""
import numpy as np
from scipy.integrate import solve_ivp
import pandas as pd

# masses (kg)
M_sun = 1.9885e30
M_earth = 5.972e24
M_jupiter = 1.898e27

G = 6.67430e-11


def derivatives(t, y):
    # y contains positions and velocities for Earth and Jupiter in 2D
    # structure: [x_e,y_e, vx_e,vy_e, x_j,y_j, vx_j,vy_j]
    x_e, y_e, vx_e, vy_e, x_j, y_j, vx_j, vy_j = y
    # distances
    r_e = np.hypot(x_e, y_e)
    r_j = np.hypot(x_j, y_j)
    r_ej = np.hypot(x_e - x_j, y_e - y_j)

    # accelerations due to Sun
    ax_e = -G * M_sun * x_e / r_e**3
    ay_e = -G * M_sun * y_e / r_e**3
    ax_j = -G * M_sun * x_j / r_j**3
    ay_j = -G * M_sun * y_j / r_j**3
    # mutual interaction
    ax_e += -G * M_jupiter * (x_e - x_j) / r_ej**3
    ay_e += -G * M_jupiter * (y_e - y_j) / r_ej**3
    ax_j += -G * M_earth * (x_j - x_e) / r_ej**3
    ay_j += -G * M_earth * (y_j - y_e) / r_ej**3

    return [vx_e, vy_e, ax_e, ay_e, vx_j, vy_j, ax_j, ay_j]


def run_simulation(output_csv: str = 'three_body.csv', years: float = 10):
    # initial conditions (AU and AU/day to SI)
    AU = 1.496e11
    # Earth at 1 AU on x-axis, circular velocity
    x_e0, y_e0 = AU, 0
    vx_e0, vy_e0 = 0, 29_780  # m/s
    # Jupiter at 5.2 AU
    x_j0, y_j0 = 5.2 * AU, 0
    vx_j0, vy_j0 = 0, 13_070

    y0 = [x_e0, y_e0, vx_e0, vy_e0, x_j0, y_j0, vx_j0, vy_j0]
    t_span = (0, years * 365 * 24 * 3600)
    t_eval = np.linspace(t_span[0], t_span[1], 1000)
    sol = solve_ivp(derivatives, t_span, y0, t_eval=t_eval, rtol=1e-9)
    df = pd.DataFrame(sol.y.T, columns=['x_e','y_e','vx_e','vy_e','x_j','y_j','vx_j','vy_j'])
    df['t'] = sol.t
    df.to_csv(output_csv, index=False)
    print(f"exported {output_csv}")

if __name__ == '__main__':
    run_simulation()
