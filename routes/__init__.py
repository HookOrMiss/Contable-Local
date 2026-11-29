from routes.accounts_routes import register_routes as register_accounts_routes
from routes.investments_routes import register_routes as register_investments_routes
from routes.simulations_routes import register_routes as register_simulations_routes
from routes.cashflow_routes import register_routes as register_cashflow_routes
from routes.ai_routes import register_routes as register_ai_routes
from routes.system_routes import register_routes as register_system_routes
from routes.banksync_routes import register_routes as register_banksync_routes


def register_all_routes(app):
    register_accounts_routes(app)
    register_investments_routes(app)
    register_simulations_routes(app)
    register_cashflow_routes(app)
    register_ai_routes(app)
    register_system_routes(app)
    register_banksync_routes(app)
