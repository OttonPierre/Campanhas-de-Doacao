from rest_framework.permissions import SAFE_METHODS, BasePermission


class SomenteAdminEscreve(BasePermission):
    """Permite leitura pública e restringe escrita a administradores (is_staff)."""

    message = 'Apenas administradores podem realizar esta operação.'

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)


class DonoOuAdmin(BasePermission):
    """Permite acesso apenas ao dono da doação ou a um administrador."""

    message = 'Você não tem permissão para acessar ou alterar esta doação.'

    def has_object_permission(self, request, view, obj):
        if not request.user or not request.user.is_authenticated:
            return False
        return bool(request.user.is_staff or obj.doador_id == request.user.id)
