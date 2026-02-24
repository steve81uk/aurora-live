"""ExoPlanetSim plugin providing simple exoplanet simulation and ML regression.

Uses astropy for coordinates and scikit-learn for regressors.
"""

from astropy.time import Time
from astropy.coordinates import SkyCoord
import astropy.units as u
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor

from .base_planet import BasePlanet

class ExoPlanet(BasePlanet):
    def __init__(self, mass: float, spin: float, magnetic_moment: float, semi_major_axis: float, eccentricity: float):
        super().__init__(mass, spin, magnetic_moment)
        self.semi_major_axis = semi_major_axis  # AU
        self.eccentricity = eccentricity

    def position(self, time: float):
        # simple circular Keplerian orbit calculation
        # time is Julian date
        # returns SkyCoord in AU
        # placeholder: just return on x-axis
        return SkyCoord(self.semi_major_axis * u.au, 0 * u.au, frame='icrs')

class ExoPlanetSimulator:
    def __init__(self):
        self.planets = []
        self.model = LinearRegression()

    def add_planet(self, planet: ExoPlanet):
        self.planets.append(planet)

    def simulate(self, jd: float):
        positions = {}
        for p in self.planets:
            positions[p] = p.position(jd)
        return positions

    def train_regressor(self, X, y):
        # uses scikit-learn
        self.model.fit(X, y)

    def predict(self, X):
        return self.model.predict(X)
