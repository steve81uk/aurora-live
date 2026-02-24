from abc import ABC, abstractmethod

class BasePlanet(ABC):
    """Abstract base for planetary objects.

    Defines common physical attributes and behaviour.
    """

    def __init__(self, mass: float, spin: float, magnetic_moment: float):
        # mass in kilograms
        self.mass = mass
        # spin period in hours
        self.spin = spin
        # magnetic moment in A·m^2
        self.magnetic_moment = magnetic_moment

    @abstractmethod
    def position(self, time):
        """Return the coordinates of the planet at the given time.

        Parameters
        ----------
        time : float
            Julian date or other time representation.
        """
        pass

    def __repr__(self):
        return f"<{{self.__class__.__name__}} mass={self.mass}kg spin={self.spin}h "
               f"magmoment={self.magnetic_moment}A·m²>"