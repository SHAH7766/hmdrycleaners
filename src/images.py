import sys,os
from PIL import Image,ImageChops
O,D=sys.argv[1],sys.argv[2]
for n,o in {'Laundry':'dry-cleaning','Final':'laundry-press','SteamPress':'steam-ironing','stain':'stain-treatment'}.items():
    im=Image.open(f'{O}/{n}.png').convert('RGB');w,h=im.size;t=.8
    cw=min(w,int(h*t)); 
    cx={'Laundry':.5,'Final':.42,'SteamPress':.56,'stain':.5}[n]*w
    x=int(max(0,min(w-cw,cx-cw/2)));im=im.crop((x,0,x+cw,h))
    for s in (360,640): im.resize((s,int(s/t)),Image.LANCZOS).save(f'{D}/{o}-{s}.webp',quality=76,method=6)
im=Image.open(f'{O}/Img1.jpg').convert('RGB');im.save(f'{D}/conveyor.webp',quality=78,method=6)
L={'Picture_1.jpg':'civil-services-academy','Picture_1.png':'packages-mall','Picture2.png':'sapphire','Picture3.jpg':'j','Picture4.png':'lgs','Picture5.png':'dera','Picture6.jpg':'rupali','Picture6.png':'soneri-bank','Picture7.png':'lake-city','Picture8.jpg':'dunya','Picture9.jpg':'royal-palm'}
for f,o in L.items():
    im=Image.open(f'{O}/{f}').convert('RGBA');bg=Image.new('RGBA',im.size,'white');bg.alpha_composite(im);im=bg.convert('RGB')
    im=im.crop((2,3,im.width-2,im.height-2))
    if o not in('j','dunya'):
        b=ImageChops.difference(im,Image.new('RGB',im.size,'white')).convert('L').point(lambda v:255 if v>24 else 0).getbbox();im=im.crop(b)
    im.thumbnail((240,128),Image.LANCZOS);im.save(f'{D}/logo-{o}.webp',quality=82,method=6);print(o,im.size)
