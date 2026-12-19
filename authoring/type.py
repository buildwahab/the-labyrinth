"""Weathered mineral finish for the title."""
import numpy as np
from PIL import Image
rng=np.random.default_rng(928)
n=np.zeros((420,1900))
for scale,amount in [(1,10),(3,8),(12,6),(45,5),(110,5)]:
 a=Image.fromarray(rng.normal(0,amount,(420//scale,1900//scale)).astype('f'))
 n+=np.asarray(a.resize((1900,420),Image.Resampling.BICUBIC))
n+=np.minimum(n+29,0)*5
n-=np.arange(420)[:,None]*.052
Image.fromarray(np.clip(n[:,:,None]+[252,249,236],0,255).astype('uint8')).save('assets/type.png')
