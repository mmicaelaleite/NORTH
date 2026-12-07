"""A3.6 — gera CINs SINTÉTICAS para medir o método da DEC-022 (só no ambiente local, fora do git).

Base: o espécime oficial da CIN (dados fictícios, data/datasets/cin-exemplo/modelo-cin-govbr.jpg).
Em cada cópia: uma data de nascimento fictícia no campo "DD / MM / AAAA" e, na foto, um rosto do
LFW (conjunto público de pesquisa, data/datasets/lfw). A "selfie" é OUTRA foto da mesma pessoa do LFW.
Variações: escala, rotação leve, brilho e qualidade JPEG, para imitar fotos de celular.

Nenhuma pessoa real da North e nenhum documento real: só espécime + rostos públicos de pesquisa.
Saída: data/datasets/cin-sintetico/ (imagens + manifesto.json). Requer Python 3 com Pillow.
Uso: python3 scripts/age/gerar-cin-sintetica.py [quantidade=60] [semente=7]
"""
import json, os, random, sys
from datetime import date
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BASE = os.path.join(ROOT, "data", "datasets", "cin-exemplo", "modelo-cin-govbr.jpg")
LFW = os.path.join(ROOT, "data", "datasets", "lfw", "lfw")
OUT = os.path.join(ROOT, "data", "datasets", "cin-sintetico")
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

n = int(sys.argv[1]) if len(sys.argv) > 1 else 60
rng = random.Random(int(sys.argv[2]) if len(sys.argv) > 2 else 7)
os.makedirs(OUT, exist_ok=True)

people = sorted(p for p in os.listdir(LFW) if len(os.listdir(os.path.join(LFW, p))) >= 2)
rng.shuffle(people)
base = Image.open(BASE).convert("RGB")
font = ImageFont.truetype(FONT, 15)
today = date(2026, 12, 7)
items = []
for i in range(n):
    person = people[i]
    fotos = sorted(os.listdir(os.path.join(LFW, person)))
    doc_face, selfie = fotos[0], fotos[1]
    impostor = people[(i + n) % len(people)]
    minor = i % 4 == 3  # 1 em cada 4: menor de 18
    year = rng.randint(2009, 2014) if minor else rng.randint(1955, 2006)
    d = date(year, rng.randint(1, 12), rng.randint(1, 28))
    img = base.copy()
    draw = ImageDraw.Draw(img)
    draw.rectangle([238, 335, 372, 354], fill=(236, 240, 226))
    draw.text((240, 336), f"{d.day:02d} / {d.month:02d} / {d.year}", fill=(30, 30, 30), font=font)
    face = Image.open(os.path.join(LFW, person, doc_face)).convert("RGB").crop((55, 45, 195, 225))
    img.paste(face.resize((180, 227)), (25, 178))
    s = rng.uniform(0.7, 1.3)
    img = img.resize((int(img.width * s), int(img.height * s)))
    img = img.rotate(rng.uniform(-2, 2), expand=True, fillcolor=(200, 200, 200))
    img = ImageEnhance.Brightness(img).enhance(rng.uniform(0.85, 1.15))
    name = f"{i:03d}-cin.jpg"
    img.save(os.path.join(OUT, name), quality=rng.randint(60, 92))
    items.append({
        "cin": name,
        "selfie": os.path.join(person, selfie),
        "impostor": os.path.join(impostor, sorted(os.listdir(os.path.join(LFW, impostor)))[0]),
        "nascimento": d.isoformat(),
        "maior": not minor,
    })
with open(os.path.join(OUT, "manifesto.json"), "w", encoding="utf-8") as f:
    json.dump({"hoje": today.isoformat(), "itens": items}, f, ensure_ascii=False, indent=1)
print(f"{len(items)} CINs sintéticas em {OUT}")
