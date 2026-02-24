"""TimeDilator utility for Aurora CLI.

Shifts planetary hitboxes and axes according to plate motions using PyGPlates.
"""

from datetime import datetime, timedelta
import pygplates

class TimeDilator:
    def __init__(self, tectonic_model_path: str):
        self.model_path = tectonic_model_path
        self.reconstruction = pygplates.TectonicReconstruction(self.model_path)

    def dilate(self, year_offset: int):
        """Return reconstructed coordinates for J2000 bodies shifted by year_offset."""
        # Negative year_offset means before present
        t = pygplates.TimePeriod(year_offset)
        self.reconstruction.reconstruct(t)
        # placeholder: user would query features, here we return empty dict
        return {}
