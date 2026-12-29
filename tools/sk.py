import numpy as np, glob
from PIL import Image,ImageDraw,ImageFont
from fontTools.ttLib import TTFont
from skimage.morphology import skeletonize
from scipy import ndimage as nd
f=TTFont('f/node_modules/@fontsource/noto-naskh-arabic/files/noto-naskh-arabic-arabic-400-normal.woff2');f.flavor=None;f.save('nn.ttf')
F=ImageFont.truetype('nn.ttf',300)
def comps(ch):
    im=Image.new('L',(600,600),0);ImageDraw.Draw(im).text((130,-20),ch,font=F,fill=255)
    a=np.array(im)>128;l,n=nd.label(a,np.ones((3,3)));s=nd.sum(a,l,range(1,n+1));m=int(np.argmax(s))+1
    return a,l==m,[(tuple(nd.center_of_mass(l==i+1)[::-1]),s[i]) for i in range(n) if i+1!=m]
if __name__=='__main__':
    B='ابجدرسصطعفقکلمنوهءى'
    W=Image.new('RGB',(5*330,4*330),'white')
    for k,ch in enumerate(B):
        a,m,d=comps(ch);ys,xs=np.where(m);x0,x1,y0,y1=xs.min(),xs.max(),ys.min(),ys.max()
        sk=skeletonize(nd.binary_opening(m,iterations=2) if 0 else m)
        n=nd.convolve(sk.astype(int),np.ones((3,3)),mode='constant')-1
        z=300/max(x1-x0,y1-y0,1);im=Image.new('RGB',(330,330),'white');dr=ImageDraw.Draw(im)
        t=lambda x,y:(10+(x-x0)*z,15+(y-y0)*z)
        for y,x in zip(*np.where(m)):
            p=t(x,y);dr.rectangle([p[0],p[1],p[0]+z,p[1]+z],fill=(215,235,225))
        for y,x in zip(*np.where(sk)):
            p=t(x,y);dr.rectangle([p[0]-1,p[1]-1,p[0]+1,p[1]+1],fill='black')
        for y,x in zip(*np.where(sk&(n==1))):
            p=t(x,y);dr.text(p,f'{x-x0},{y-y0}',fill='red')
        jl,jn=nd.label(sk&(n>=3),np.ones((3,3)))
        for y,x in nd.center_of_mass(jl>0,jl,range(1,jn+1)):
            p=t(x,y);dr.text(p,f'{x-x0:.0f},{y-y0:.0f}',fill='blue')
        dr.text((5,2),f'{k} w{x1-x0} h{y1-y0}',fill='green')
        W.paste(im,((k%5)*330,(k//5)*330))
    W.save('sk.png')
