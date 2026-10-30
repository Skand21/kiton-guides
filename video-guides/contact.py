from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import sys
folder = Path(sys.argv[1]); key = sys.argv[2]
images = [Image.open(folder / f'{key}-{part}.png').convert('RGB') for part in ['begin','middle','end']]
w,h = images[0].size; mobile = w < 600
sheet = Image.new('RGB', (w*3, h+28) if mobile else (w,h*3+84), 'white')
draw = ImageDraw.Draw(sheet); font = ImageFont.truetype('C:/Windows/Fonts/arial.ttf',20)
for i,(im,label) in enumerate(zip(images,['BEGIN','MIDDLE','END'])):
    x,y=(i*w,0) if mobile else (0,i*(h+28))
    draw.text((x+8,y+2),key+' / '+label,fill='#172034',font=font)
    sheet.paste(im,(x,y+28))
sheet.save(folder / f'{key}-contact.png')
