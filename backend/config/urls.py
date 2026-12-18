from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import HttpResponse
from django.urls import include, path


def root_view(request):
    html = """<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Campanhas de Doação — Backend API</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f6f8f7; color: #142822; margin: 0; padding: 40px 20px; }
    .box { max-width: 560px; margin: 0 auto; background: #fff; border: 1px solid #dce4e0; border-radius: 14px; padding: 28px; box-shadow: 0 2px 10px rgba(0,0,0,0.05); }
    h1 { margin-top: 0; font-size: 1.45rem; color: #0f766e; }
    p { color: #526760; line-height: 1.5; }
    ul { padding-left: 18px; line-height: 1.9; }
    a { color: #0f766e; font-weight: 600; text-decoration: none; }
    a:hover { text-decoration: underline; }
    code { background: #eff4f2; padding: 2px 6px; border-radius: 5px; font-size: 0.9em; }
  </style>
</head>
<body>
  <div class="box">
    <h1>Campanhas de Doação — API Django</h1>
    <p>O servidor backend está em execução. A interface web em React roda separadamente no Vite.</p>
    <ul>
      <li><a href="/api/docs/">Documentação interativa (Swagger)</a> — <code>/api/docs/</code></li>
      <li><a href="/api/campanhas/">Endpoints da API REST</a> — <code>/api/</code></li>
      <li><a href="/admin/">Painel Administrativo Django</a> — <code>/admin/</code></li>
      <li><a href="http://localhost:5173">Aplicação Web (React + Vite)</a> — <code>npm run dev</code> na pasta <code>frontend/</code></li>
    </ul>
  </div>
</body>
</html>"""
    return HttpResponse(html)


urlpatterns = [
    path('', root_view, name='root'),
    path('admin/', admin.site.urls),
    path('api/', include('app.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
