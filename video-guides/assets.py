"""Own reusable teaching samples; no downloaded/course/student content."""
from pathlib import Path
import sys, subprocess
from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=True)
font = Path('C:/Windows/Fonts/arial.ttf')
pdfmetrics.registerFont(TTFont('GuideArial', str(font)))
for filename, title, lines in [
    ('theory.pdf', 'Линейные уравнения', ['Учебный образец для видеогайда КИТОН.', '2x + 3 = 7', 'Вычтем 3 из обеих частей: 2x = 4.', 'Разделим на 2: x = 2.', 'Проверка: 2 · 2 + 3 = 7.']),
    ('solution.pdf', 'Решение', ['Демонстрационный файл. Реального ученика нет.', '2x + 3 = 7', '2x = 4', 'x = 2', 'Ответ: 2. Проверка выполнена.']),
]:
    c = canvas.Canvas(str(out / filename), pagesize=(595, 842))
    c.setFont('GuideArial', 23); c.drawString(48, 770, title)
    c.setFont('GuideArial', 16)
    for i, line in enumerate(lines): c.drawString(48, 710-i*45, line)
    c.setFont('GuideArial', 11); c.drawString(48, 50, 'Собственный материал демонстрации, 30.10.2026.')
    c.save()

for i, equation in enumerate(['2x + 3 = 7', '2x = 4', 'x = 2']):
    im = Image.new('RGB', (960, 540), 'white'); d = ImageDraw.Draw(im)
    d.text((50, 45), 'Линейное уравнение', fill='#172034', font=ImageFont.truetype(str(font), 36))
    d.text((50, 200), equation, fill='#194dc9', font=ImageFont.truetype(str(font), 82))
    d.text((50, 430), 'Собственный учебный образец КИТОН', fill='#526176', font=ImageFont.truetype(str(font), 24))
    im.save(out / f'lesson-{i}.png')
subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-n', '-framerate', '1/3', '-i', str(out/'lesson-%d.png'), '-t', '9', '-r', '25', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(out/'lesson.mp4')], check=True)
print('Own theory PDF, solution PDF and 9-second MP4 generated.')
