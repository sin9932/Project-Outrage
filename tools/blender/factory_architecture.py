"""Low barrel-vault vehicle works, redesigned from the supplied industrial references.
Blender +Z up, end loading +X; the 4x3 foundation and runtime hinges are retained.
"""
import math

def build(a):
    box,cyl,mesh=a.box,a.cylinder,a.mesh
    silver,dark,black,steel,trim,team=a.armor,a.edge,a.black,a.steel,a.trim,a.team
    def arch(name,x0,x1,ry,rz,thick,mat,group):
        n=33;verts=[]
        for x in (x0,x1):
            for inset in (0,thick):
                verts.extend((x,max(.02,ry-inset)*math.cos(i*math.pi/(n-1)),1.8+max(.02,rz-inset)*math.sin(i*math.pi/(n-1))) for i in range(n))
        faces=[]
        for i in range(n-1):
            faces.extend([(i,i+1,2*n+i+1,2*n+i),(n+i,3*n+i,3*n+i+1,n+i+1),(i,n+i,n+i+1,i+1),(2*n+i,2*n+i+1,3*n+i+1,3*n+i)])
        faces.extend([(0,2*n,3*n,n),(n-1,2*n-1,4*n-1,3*n-1)])
        return mesh(name,verts,faces,mat,group,.025)
    def roof(name,x0,x1,t0,t1,ry,rz,mat,group):
        v=[]
        for x in (x0,x1):
            for inset in (0,.13):
                for t in (t0,t1):v.append((x,max(.02,ry-inset)*math.cos(t),1.8+max(.02,rz-inset)*math.sin(t)))
        return mesh(name,v,[(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5),(0,2,3,1),(4,5,7,6)],mat,group,.012)
    box('Integrated factory foundation',(0,0,.10),(21.9,16.35,.20),a.roofmat,'Hull',.10)
    box('Recessed production floor',(0,0,.28),(20.6,12.6,.32),steel,'Floor',.03)
    for y in (-4.4,4.4):box('Wheel lane curb',(.2,y,.47),(18.8,.16,.12),trim,'Floor',.02)
    for side in (-1,1):
        group='WallL' if side<0 else 'WallR'
        box('Low structural wall',(-.5,side*6.30,.98),(19.8,.42,1.5),dark,group,.08)
        for x in (-8,-4,0,4,8):
            box('Cast foot',(x,side*6.52,.48),(.65,1.4,.7),trim,group,.10)
            box('Inset service grille',(x,side*6.54,1.13),(2.5,.09,.67),black,group,.03)
            for z in (.92,1.10,1.28):box('Service louvre',(x,side*6.61,z),(2.35,.08,.045),silver,group,.01)
        cyl('Roof hinge spine',(-.5,side*6.38,1.8),.16,19.6,steel,'RoofFrame',axis='X')
        group='RoofL' if side<0 else 'RoofR'
        lo,hi=(math.pi/2,math.pi) if side<0 else (0,math.pi/2)
        for bay in range(6):
            x0=-10.25+bay*3.24;x1=x0+3.18
            for k in range(12):
                t0=lo+(hi-lo)*k/12;t1=lo+(hi-lo)*(k+1)/12
                roof('Brushed curved roof',x0,x1,t0,t1,6.40,4.25,silver,group)
            for k in range(12):
                roof('Raised cast arch rib',x0,x0+.16,lo+(hi-lo)*k/12,lo+(hi-lo)*(k+1)/12,6.52,4.37,dark,group)
            # One narrow ownership spine, following the ridge instead of patchwork.
            k=0 if side<0 else 11
            roof('Faction ridge cap',x0+.18,x1,lo+(hi-lo)*k/12,lo+(hi-lo)*(k+1)/12,6.45,4.31,team,group)
    arch('Deep portal casting',8.40,9.48,6.88,4.73,.72,dark,'Front')
    arch('Machined portal face',9.48,9.66,6.78,4.63,.31,silver,'Front')
    arch('Inner aperture reveal',8.1,9.52,6.02,3.89,.17,steel,'Front')
    for i in range(15):
        t=(i+.5)*math.pi/15
        cyl('Portal locking pin',(9.76,6.53*math.cos(t),1.8+4.38*math.sin(t)),.13,.14,steel,'Front',axis='X',vertices=12)
    for side in (-1,1):
        box('Portal cast shoe',(9.1,side*6.40,.9),(1.4,1.24,1.8),dark,'Front',.16)
        box('Portal warning light',(9.85,side*5.78,1.35),(.10,.17,.48),a.light,'Front',.025)
    # Curved fixed infill around a clear rectangular vehicle aperture.
    for side in (-1,1):
        ys=[side*(4.25+1.73*i/12) for i in range(13)]
        points=[(y,.43) for y in ys]+[(y,1.8+3.87*math.sqrt(max(0,1-(y/6.02)**2))) for y in reversed(ys)]
        n=len(points);v=[(x,y,z) for x in (8.4,8.8) for y,z in points]
        mesh('Portal spandrel',v,[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],dark,'Front',.02)
    box('Shutter header',(8.92,0,4.93),(.70,8.72,.34),dark,'Front',.06)
    box('Fast rolling shutter',(8.65,0,2.65),(.24,8.42,4.35),a.panel,'Door',.025)
    for z in [0.6+i*.24 for i in range(18)]:box('Shutter pressed slat',(8.81,0,z),(.055,8.38,.055),steel,'Door',.008)
    mesh('Broad exit ramp',[(8.8,-5.75,.46),(12.2,-5.15,.03),(12.2,5.15,.03),(8.8,5.75,.46),
                          (8.8,-5.75,0),(12.2,-5.15,0),(12.2,5.15,0),(8.8,5.75,0)],
         [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],steel,'Ramp',.03)
    for i in range(9):
        x=9+i*.34
        box('Ramp cross tread',(x,0,.47-(x-8.8)*.126),(.10,9.9,.05),trim,'Ramp',.01)
    arch('Rear sealed arch',-10.48,-10.20,6.38,4.23,6.36,a.panel,'Rear')
    box('Rear lower bulkhead',(-10.33,0,1.02),(.28,12.65,1.6),dark,'Rear',.03)
    # Round control drum with a domed cap and swept industrial fins.
    cx,cy=-8.6,-6.15
    cyl('Control drum footing',(cx,cy,.63),1.90,.85,dark,'Equipment',vertices=32)
    cyl('Control drum body',(cx,cy,3.2),1.55,4.4,silver,'Equipment',vertices=32)
    cyl('Control observation belt',(cx,cy,4.90),1.59,.63,black,'Equipment',vertices=32)
    for z in (1.4,4.5,5.35):cyl('Control ring',(cx,cy,z),1.68,.18,dark,'Equipment',vertices=32)
    cyl('Control faction collar',(cx,cy,1.70),1.58,.35,team,'Equipment',vertices=32)
    # Revolved hemisphere roof, recognizably unlike the previous square tower.
    v=[(cx+1.70*math.cos(t)*math.cos(j*math.tau/32),cy+1.70*math.cos(t)*math.sin(j*math.tau/32),5.48+1.05*math.sin(t)) for t in [i*math.pi/16 for i in range(9)] for j in range(32)]
    faces=[(i*32+j,i*32+(j+1)%32,(i+1)*32+(j+1)%32,(i+1)*32+j) for i in range(8) for j in range(32)]
    mesh('Domed command roof',v,faces,silver,'Equipment',.01)
    cyl('Control aerial',(cx,cy,7.0),.045,1.45,steel,'Equipment',vertices=8)
    for y in (-7.8,-4.5):
        outline=[(-10.2,.5),(-9.6,.5),(-8.7,6.2),(-8.95,7.8),(-9.4,7.4),(-9.6,4.0),(-10.5,2.0)]
        n=len(outline);v=[(x,yy,z) for yy in (y-.13,y+.13) for x,z in outline]
        mesh('Swept control fin',v,[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],trim,'Equipment',.07)
    for x in (-4.7,4.8):
        y=-7.12
        cyl('Vent column base',(x,y,.75),.88,.95,dark,'Equipment',vertices=24)
        cyl('Vent column',(x,y,1.83),.63,1.75,silver,'Equipment',vertices=24)
        cyl('Vent turbine rim',(x,y,2.82),.83,.25,trim,'Equipment',vertices=24)
        cyl('Vent turbine well',(x,y,2.96),.65,.04,black,'Equipment',vertices=24)
        for k in range(6):box('Turbine blade',(x,y,3.0),(1.12,.12,.04),steel,'Equipment',.01,rotation=(0,0,k*math.pi/6))
        cyl('Vent hub',(x,y,3.03),.17,.10,silver,'Equipment',vertices=16)
    for x in (-6,-2,2,6):
        cyl('Rear horizontal compressor',(x,6.95,1.03),.67,2.4,silver,'Equipment',axis='X',vertices=24)
        for dx in (-1,1):cyl('Compressor clamp',(x+dx,6.95,1.03),.73,.13,dark,'Equipment',axis='X',vertices=24)
    for x in (-4.7,4.8):
        box('Service pipe',(x,-6.63,.72),(.23,1.1,.23),steel,'Equipment',.06)
    for group in ('Front','Door','Ramp'):
        for obj in a.parts[group]:obj.location.x += .9
    return {'revision':3,'worldUnitsPerMetre':20,'footprint':[4,3],
            'modelYaw':0,'exitHeading':0,'exitLocal':[9.62,0,0],
            'roofAxis':'x','buildSeconds':1.6,
            'style':'low ribbed vault, deep arch portal, domed control drum and swept fins',
            'groundBoundsMetres':[-10.95,-8.175,10.95,8.175]}
