from rest_framework.throttling import ScopedRateThrottle, UserRateThrottle

class ThrottleConnexion(ScopedRateThrottle): scope="connexion"
class ThrottleCreationFacture(UserRateThrottle): scope="creation_facture"
