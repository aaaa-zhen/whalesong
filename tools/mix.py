"""Mix a stand-alone soundtrack from lossless renders of the in-game layers."""
from pathlib import Path
import subprocess
import numpy as np
from scipy.io import wavfile

rate=32000
def ramp(t,a,b):
    u=np.clip((t-a)/(b-a),0,1)
    return u*u*(3-2*u)

def read(track):
    sr,y=wavfile.read('qa/'+track+'.wav')
    assert sr==rate
    return y
def main():
    length=138
    mix=np.zeros((rate*length,2),np.float32)
    t=np.arange(rate*120,dtype=np.float32)/rate
    level=ramp(t,0,2)*(1-ramp(t,114.4,119.3))
    lift=ramp(t,11,25)*.51-ramp(t,43,61)*.39+ramp(t,67,102)*.87
    for track,weight in [('horizon',.73-.11*lift),('tide',.87-.19*lift),('flight',.029+.89*lift)]:
        mix[:rate*120,:]+=read(track)*(level*weight)[:,None]
    mix[rate*116:,:]+=read('sunrise')*.79
    mix=np.tanh(mix*1.27)
    print('Soundtrack peak %.1f dB, RMS %.1f dB'%(20*np.log10(np.abs(mix).max()),20*np.log10(np.mean(mix*mix)**.5)))
    Path('extras').mkdir(exist_ok=True)
    cover=Path('qa/cover.jpg')
    image=['-i',str(cover),'-map','0:a','-map','1:v','-codec:v','copy','-disposition:v:0','attached_pic'] if cover.exists() else []
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ar',str(rate),'-ac','2','-i','-',*image,
        '-c:a','libmp3lame','-b:a','224k','-id3v2_version','3','-metadata','title=鲸归天海',
        '-metadata','album=沙海鲸歌 · Whalesong','-metadata','genre=Soundtrack','extras/沙海鲸歌 - 原声.mp3'],
        input=mix.astype('<f4').tobytes(),check=True)
if __name__=='__main__': main()
