import gzip,json,numpy as np
def unpack(f):
 b=gzip.open('.work/ara/assets/'+f+'.pack').read()
 n=int.from_bytes(b[4:8],'little')
 d=json.loads(b[8:n+8])
 return d['meta'],{a['name']:np.frombuffer(b,a['type'][:-5].lower(),a['length'],8+n+a['offset']) for a in d['arrays']}
meta,mesh=unpack('base')
t,m=unpack('targets')
v=mesh['positions'].reshape(-1,3).copy()
i,l,s=t['targets']['macrodetails/african-male-young']
sl=slice(i,i+l)
idx=m['idx'][sl].cumsum()
for j,c in enumerate('xyz'):
 v[idx,j]+=s*(m[c+'lo'][sl]+m[c+'hi'][sl].astype(np.int8).astype(int)*256).cumsum()
from PIL import Image
# Sample the skin at vertices. Keep only the head and neck in the shipped mesh.
skin=np.array(Image.open('.work/ara/assets/textures/skin_young_african_male.jpg').convert('RGB'))
u,w=mesh['uvs'].reshape(-1,2).T
colors=skin[((1-w)*len(skin)).astype(int)%len(skin),(u*skin.shape[1]).astype(int)%skin.shape[1]]
faces=mesh['faceVerts'].reshape(-1,4)
uv=mesh['faceUVs'].reshape(-1,4)
keep=v[faces,1].min(axis=1)>7.44
indices,quads=np.unique(faces[keep].flatten(),return_inverse=True)
quads=quads.reshape(-1,4)
rgb=np.zeros_like(v)
rgb[faces[keep]]=colors[uv[keep]]
p=(v[indices]-[0,10.18,.49])*[10,-10,10]
with open('assets/head.bin','wb') as f:
 np.array([len(indices)],'<u2').tofile(f)
 (p*100).round().astype('<i2').tofile(f)
 quads[:,[0,1,2,0,2,3]].astype('<u2').tofile(f)
 rgb[indices].astype('u1').tofile(f)
