from .catalog import router as catalog_router
from .order import router as order_router
from .start import router as start_router
from .tryon import router as tryon_router

routers = [start_router, catalog_router, tryon_router, order_router]
