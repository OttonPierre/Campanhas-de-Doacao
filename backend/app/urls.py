from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .views import (
    AlterarSenhaView,
    CadastroView,
    CampanhaViewSet,
    DoacaoViewSet,
    EuView,
    PontoColetaViewSet,
)

router = DefaultRouter()
router.register('pontos', PontoColetaViewSet, basename='ponto')
router.register('campanhas', CampanhaViewSet, basename='campanha')
router.register('doacoes', DoacaoViewSet, basename='doacao')

urlpatterns = [
    path('auth/cadastro/', CadastroView.as_view(), name='auth-cadastro'),
    path('auth/login/', TokenObtainPairView.as_view(), name='auth-login'),
    path('auth/renovar/', TokenRefreshView.as_view(), name='auth-renovar'),
    path('auth/eu/', EuView.as_view(), name='auth-eu'),
    path('auth/alterar-senha/', AlterarSenhaView.as_view(), name='auth-alterar-senha'),
    path('schema/', SpectacularAPIView.as_view(), name='schema'),
    path('docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('', include(router.urls)),
]
