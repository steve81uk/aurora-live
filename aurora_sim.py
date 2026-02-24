"""Entry point for the aurora CLI simulator subcommand."""

import argparse
from datetime import datetime, timedelta

from plugins.exoplanet_sim import ExoPlanetSimulator, ExoPlanet
from plugins.history_engine import HistoryEngine


def main():
    parser = argparse.ArgumentParser(prog="aurora")
    sub = parser.add_subparsers(dest="command")

    sim = sub.add_parser("simulate", help="run exoplanet simulation")
    sim.add_argument("--time", type=float, required=True,
                     help="time offset in millions of years (negative for past)")

    args = parser.parse_args()

    if args.command == "simulate":
        # convert millions of years to Julian date offset (approx)
        now = datetime.utcnow()
        jd_now = 2451545.0  # approximate J2000
        offset_days = args.time * 1e6 * 365.25
        target_jd = jd_now + offset_days

        engine = HistoryEngine(maxlen=500)
        sim = ExoPlanetSimulator()
        # add a sample planet
        sim.add_planet(ExoPlanet(5.97e24, 24, 7.94e22, 1.0, 0.0167))
        positions = sim.simulate(target_jd)
        engine.record({"jd": target_jd, "positions": positions})

        print(f"Simulation at JD {target_jd}:" )
        for p, pos in positions.items():
            print(f"  {p}: {pos}")

if __name__ == "__main__":
    main()