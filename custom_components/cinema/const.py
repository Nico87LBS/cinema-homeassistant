"""Constantes de l'intégration Cinema."""

from __future__ import annotations

from datetime import timedelta
import logging
from typing import Final

DOMAIN: Final = "cinema"
LOGGER: Final = logging.getLogger(__package__)

# Version de l'API locale de Cinema comprise par cette intégration.
API_VERSION: Final = 1
SCAN_INTERVAL: Final = timedelta(seconds=30)

CONF_SIDEBAR: Final = "sidebar"
CONF_ADMIN_ONLY: Final = "admin_only"
PANEL_PATH: Final = "cinema"

# Boutons des notifications Cinema envoyées à l'application mobile.
NOTIFICATION_EVENT: Final = "mobile_app_notification_action"
NOTIFICATION_PREFIX: Final = "CINEMA_SEL_"
