import asyncio
from telemetry.manager import TelemetryManager
from telemetry.base import BoundingBox

async def main():
    manager = TelemetryManager(use_live=True)
    # A box around Europe for a high chance of traffic
    bounds = BoundingBox(
        lat_max=55.0, lat_min=45.0, lon_max=15.0, lon_min=5.0
    )
    results = await manager.get_live(bounds)
    print(f"Total flights found: {len(results)}")
    for r in results[:3]:
        print(r)
    await manager.close()

if __name__ == "__main__":
    asyncio.run(main())
