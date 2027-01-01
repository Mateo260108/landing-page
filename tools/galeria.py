"""Prepara las fotos de la portada: python tools/galeria.py <carpeta> [--sin NOMBRE ...]
Las pasa a WebP en assets/img/galeria/ (sin marco blanco ni metadatos, en sRGB) y escribe data/galeria.json
con un orden en el que las parecidas no caen juntas. Pide: pip install pillow pillow-heif"""
import argparse, io, json, math, random, re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageCms, ImageOps
import pillow_heif

LADO, CALIDAD = 720, 78      # px del lado largo y calidad de las fotos
MINI = 180                   # px de las miniaturas cuadradas (ficha de VSCO en Contacto)
BLANCO = 246                 # a partir de este valor, un píxel cuenta como marco
RAIZ = Path(__file__).resolve().parent.parent
pillow_heif.register_heif_opener()


def abrir(ruta):
    im = ImageOps.exif_transpose(Image.open(ruta))
    perfil = im.info.get('icc_profile')
    im = im.convert('RGB')
    if perfil:
        try:
            im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(perfil)), ImageCms.createProfile('sRGB'))
        except ImageCms.PyCMSError as e:
            print('  perfil de color sin convertir:', ruta.name, e)
    return im


def sin_marco(im):
    """Quita el marco blanco. Arriba y abajo, y a los lados, se quita lo mismo: un cielo blanco no se confunde con el marco."""
    gris = im.convert('L').point(lambda v: 255 if v >= BLANCO else 0)
    w, h = im.size
    def borde(n, tira):
        for i in range(int(n * .42)):
            t = tira(i)
            if t.histogram()[255] < .985 * t.width * t.height:
                return i
        return int(n * .42)
    x = min(borde(w, lambda i: gris.crop((i, h // 3, i + 1, 2 * h // 3))), borde(w, lambda i: gris.crop((w - 1 - i, h // 3, w - i, 2 * h // 3))))
    y = min(borde(h, lambda i: gris.crop((w // 4, i, 3 * w // 4, i + 1))), borde(h, lambda i: gris.crop((w // 4, h - 1 - i, 3 * w // 4, h - i))))
    if x > .08 * w:          # cielo blanco a los dos lados: el marco es igual de ancho que arriba y abajo
        x = min(x, y)
    if not x and not y:
        return im
    m = 3 + w // 700         # el filo del marco está suavizado
    return im.crop((x + m if x else 0, y + m if y else 0, w - x - m if x else w, h - y - m if y else h))


def paso(n):
    """Cuánto avanza la foto de una fila a la siguiente para que las repeticiones caigan lo más lejos posible en una pantalla ancha."""
    lejos = lambda k: min(math.hypot(i / 1.7, j) for i in range(-n, n + 1) for j in range(0, n) if (i or j) and (i + k * j) % n == 0)
    return max(range(2, n // 2 + 1), key=lejos)


def ordenar(fotos, k):
    n, azar = len(fotos), random.Random(7)
    vecinas = [1, k, k - 1, k + 1]
    def parecido(a, b):
        serie = 1.6 if a['serie'] == b['serie'] else 0
        cerca = 2 if serie and abs(a['num'] - b['num']) <= 7 else 0
        return serie + cerca + max(0, 1 - math.dist(a['color'], b['color']) / 110)
    tabla = [[parecido(a, b) for b in fotos] for a in fotos]
    orden = list(range(n))
    coste = lambda p: sum(tabla[orden[p]][orden[(p + s * v) % n]] for v in vecinas for s in (1, -1))
    for it in range(120000):
        t = 1.5 * (1 - it / 120000) ** 2 + .01
        a, b = azar.sample(range(n), 2)
        antes = coste(a) + coste(b)
        orden[a], orden[b] = orden[b], orden[a]
        d = coste(a) + coste(b) - antes
        if d > 0 and azar.random() > math.exp(-d / t):
            orden[a], orden[b] = orden[b], orden[a]
    return [fotos[i] for i in orden]


args = argparse.ArgumentParser()
args.add_argument('carpeta', type=Path)
args.add_argument('--sin', nargs='*', default=[], help='nombres (sin extensión) que no se usan')
args = args.parse_args()

destino = RAIZ / 'assets/img/galeria'
destino.mkdir(parents=True, exist_ok=True)
con_mini = json.loads((RAIZ / 'data/contacto.json').read_text(encoding='utf-8'))['vsco']['photos']
rutas = {}
for ruta in sorted(args.carpeta.iterdir()):
    if ruta.suffix.lower() in {'.jpg', '.jpeg', '.png', '.heic', '.webp'} and ruta.stem not in args.sin:
        nombre = re.sub(r'[^a-z0-9]+', '-', ruta.stem.lower()).strip('-')
        while nombre in rutas:
            nombre += '-b'
        rutas[nombre] = ruta


def convertir(nombre):
    im = sin_marco(abrir(rutas[nombre]))
    if nombre in con_mini:
        ImageOps.fit(im, (MINI, MINI), Image.LANCZOS).save(destino / f'{nombre}-sm.webp', quality=72, method=6)
    im.thumbnail((LADO, LADO), Image.LANCZOS)
    im.save(destino / f'{nombre}.webp', quality=CALIDAD, method=6)
    partes = re.match(r'(.*?)-?(\d+)(?:-b)*$', nombre)
    return {'id': nombre, 'width': im.width, 'height': im.height, 'serie': partes[1] if partes else nombre,
            'num': int(partes[2]) if partes else 0, 'color': im.resize((1, 1), Image.BOX).getpixel((0, 0))}


with ThreadPoolExecutor(6) as hilos:
    fotos = list(hilos.map(convertir, rutas))
total = sum((destino / f'{f["id"]}.webp').stat().st_size for f in fotos)

k = paso(len(fotos))
lineas = ',\n'.join('    ' + json.dumps({c: f[c] for c in ('id', 'width', 'height')}) for f in ordenar(fotos, k))
(RAIZ / 'data/galeria.json').write_text(f'{{\n  "step": {k},\n  "photos": [\n{lineas}\n  ]\n}}\n', encoding='utf-8', newline='\n')
print(f'{len(fotos)} fotos, {total / 1024:.0f} KB en total, {total / 1024 / len(fotos):.0f} KB de media, paso {k}')
