"""Completed-yard-first architecture: low apron, asymmetric barrel hall and lattice crane.
Blender metres (+Z up). Every component has an explicit packed rigid pose.
The previous tall perimeter fortress is deliberately absent.
"""
import math
HALL_X, HALL_Y = 2.65, 1.35
RADIUS, RISE, SPRING = 3.0, 2.50, 2.95
REST_YAW = math.atan2(-1.05, 5.3)+math.pi
REST_PITCH, REST_EXTENSION = .08, 3.625

def build_yard(a):
    box,cyl,beam,joint,mesh,fan=a.box,a.cylinder,a.beam,a.joint,a.mesh,a.fan
    m=a.materials
    # The truck's long side cassettes become the hall's lower service armor.
    for side in (-1,1):
        n=f'Container_{side}'
        joint(n,closed=(side*1.49,.70,1.68),opened=(HALL_X+side*3.08,HALL_Y,.98),start=20,end=52)
        box('Lower service cassette',(0,0,0),(.15,5.85,1.03),m.armor,n,.04)
        box('Continuous faction fascia',(side*.087,0,.25),(.045,5.70,.35),m.edge,n,.012)
        for y in (-1.9,0,1.9):
            box('Inset access panel',(side*.09,y,-.14),(.04,1.35,.35),m.panel,n,.015)
            for z in (-.26,-.10):box('Service louvre',(side*.12,y,z),(.03,1.02,.035),m.black,n,0)
    # Four structural bays. Roof petals are designed in the deployed arch,
    # then unrolled to a shallow nested load above the chassis for transport.
    joint('Workshop',closed=(0,0,0))
    for bay in range(4):
        yc=-1.29+bay*1.76
        for side in (-1,1):
            n=f'HallWall_{side}_{bay}'
            joint(n,'Workshop',closed=(0,-.35+bay*.85,1.10+(side+1)*.06),
                  opened=(HALL_X+side*3.03,yc,1.62),rotation=(0,side*math.pi/2,0),
                  turn=(0,0,0),start=28+bay*2,end=58+bay*2)
            box('Concrete service wall',(0,0,0),(.23,1.72,2.50),m.armor,n,.035)
            box('Recessed wall field',(side*.126,0,-.07),(.035,1.44,1.77),m.armor,n,.025)
            box('Wall upright',(side*.15,-.77,0),(.12,.13,2.60),m.edge,n,.02)
            box('Eave color panel',(side*.16,0,.98),(.08,1.64,.47),m.team,n,.02)
        for section in range(4):
            lo=-math.pi/2+section*math.pi/4
            hi=lo+math.pi/4;mid=(lo+hi)/2
            xm,zm=RADIUS*math.sin(mid),RISE*math.cos(mid)
            n=f'VaultPetal_{bay}_{section}'
            flatten=math.atan2(-RISE*math.sin(mid),RADIUS*math.cos(mid))
            joint(n,'Workshop',closed=(0,-.52+bay*1.12,2.13+section*.17+bay*.018),
                  opened=(HALL_X+xm,yc,SPRING+zm),rotation=(0,flatten,0),
                  turn=(0,0,0),start=39+bay*2+section,end=76+bay*2+section)
            angles=[lo+(hi-lo)*i/6 for i in range(7)]
            verts=[]
            for yy in (-.865,.865):
                verts.extend((RADIUS*math.sin(t)-xm,yy,RISE*math.cos(t)-zm) for t in angles)
                verts.extend(((RADIUS-.10)*math.sin(t)-xm,yy,(RISE-.10)*math.cos(t)-zm) for t in reversed(angles))
            size=len(angles)*2
            faces=[tuple(reversed(range(size))),tuple(range(size,size*2))]
            for k in range(size):faces.append((k,(k+1)%size,(k+1)%size+size,k+size))
            mesh('Rolled steel barrel roof',verts,faces,m.armor,n,.015)
            for yy in (-.80,.80):
                for k in range(6):
                    t,u=angles[k],angles[k+1]
                    beam('Roof structural rib',((RADIUS+.035)*math.sin(t)-xm,yy,(RISE+.035)*math.cos(t)-zm),
                         ((RADIUS+.035)*math.sin(u)-xm,yy,(RISE+.035)*math.cos(u)-zm),.06,m.edge,n)
            # Two neutral inspection hatches interrupt the broad roof surface.
            if section==1 and bay in (1,3):
                t=(lo+hi)/2
                box('Roof inspection hatch',(0,0,.035),(.58,.70,.05),m.panel,n,.025,rotation=(0,-flatten,0))
    # Deep front portal: two piers, arched collar and ribbed telescopic shutters.
    for side in (-1,1):
        n=f'PortalPier_{side}'
        joint(n,closed=(0,-.60,1.4),opened=(HALL_X+side*2.60,-2.31,1.66),
              rotation=(0,side*math.pi/2,0),turn=(0,0,0),start=25,end=61)
        box('Cast door jamb',(0,0,0),(.43,.54,2.72),m.edge,n,.045)
        box('Portal identification field',(0,-.286,.87),(.36,.035,.74),m.team,n,.015)
        for zz in (-.96,0,.96):
            cyl('Portal lock pin',(0,-.31,zz),.065,.07,m.steel,n,'Y',12,0)
        box('Recessed task lamp',(0,-.30,.22),(.24,.08,.14),m.light,n,.02)
    for section in range(4):
        lo=-math.pi/2+section*math.pi/4;hi=lo+math.pi/4;mid=(lo+hi)/2
        xm,zm=RADIUS*math.sin(mid),RISE*math.cos(mid)
        n=f'PortalArch_{section}'
        flatten=math.atan2(-RISE*math.sin(mid),RADIUS*math.cos(mid))
        joint(n,closed=(0,-.65,1.90+section*.11),opened=(HALL_X+xm,-2.31,SPRING+zm),
              rotation=(0,flatten,0),turn=(0,0,0),start=40+section,end=80+section)
        angles=[lo+(hi-lo)*i/8 for i in range(9)]
        for k in range(8):
            t,u=angles[k],angles[k+1]
            beam('Cast arch collar',(3.02*math.sin(t)-xm,0,2.52*math.cos(t)-zm),
                 (3.02*math.sin(u)-xm,0,2.52*math.cos(u)-zm),.16,m.edge,n)
        # Filled arched gable behind the portal above the rectangular shutter.
        verts=[(RADIUS*math.sin(t)-xm,.17,RISE*math.cos(t)-zm) for t in angles]
        verts.extend([(RADIUS*math.sin(hi)-xm,.17,-zm),(RADIUS*math.sin(lo)-xm,.17,-zm)])
        mesh('Arched warehouse gable',verts,[tuple(range(len(verts)))],m.panel,n)
    for course in range(2):
        n=f'WarehouseShutter_{course}'
        joint(n,closed=(0,.5,1.72+course*.09),opened=(HALL_X,-2.11,1.00+course*1.28),
              rotation=(math.pi/2,0,0),turn=(0,0,0),start=34,end=67)
        for side in (-1,1):
            leaf=f'ShutterLeaf_{course}_{side}'
            joint(leaf,n,closed=(side*.05,0,0),opened=(side*1.19,0,0),start=33,end=66)
            box('Shutter leaf',(0,0,0),(2.38,.14,1.30),m.panel,leaf,.012)
            for z in (-.52,-.26,0,.26,.52):
                box('Rolled shutter slat',(0,-.092,z),(2.34,.07,.16),m.armor,leaf,.012)
            box('Door lower shoe',(0,-.11,-.61),(2.38,.10,.10),m.edge,leaf,.015)
    # Rear wall cassettes, ground-level utilities and swept cooling fins.
    for i in range(4):
        n=f'RearWall_{i}'
        joint(n,closed=(0,.50+i*.4,1.6),opened=(HALL_X-2.25+i*1.50,4.88,1.66),
              rotation=(math.pi/2,0,0),turn=(0,0,0),start=27,end=62)
        box('Rear insulated wall',(0,0,0),(1.48,.25,2.66),m.armor,n,.03)
    for i,x in enumerate((-4.92,-2.32)):
        n=f'UtilityPlant_{i}'
        joint(n,closed=(0,1.2+i*1.3,1.02),opened=(x,3.42,.38),start=22,end=58)
        cyl('Cooling drum',(0,0,.59),1.12,1.15,m.panel,n,vertices=24,rad=.04)
        cyl('Cast drum top',(0,0,1.17),1.17,.18,m.armor,n,vertices=24,rad=.04)
        fan(0,0,1.28,.88,n)
        for yy in (-.62,.62):
            beam('Coolant pipe',(1.0,yy,.45),(1.45,yy,.45),.12,m.steel,n)
        f=f'ThermalFin_{i}'
        joint(f,closed=((i-.5)*.5,2.55,.93),opened=(x,5.16,.36),
              rotation=(math.pi/2,0,0),turn=(0,0,0),start=47,end=83)
        profile=[(-.57,0,0),(.57,0,0),(.57,.90,4.75),(-.57,.90,4.48)]
        verts=profile+[(xx,yy+.22,zz) for xx,yy,zz in profile]
        mesh('Swept heat shield',verts,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],m.armor,f,.04)
        box('Fin inset face',(0,.91,3.85),(.88,.04,.98),m.panel,f,.035)
        cyl('Rear exhaust',(0,-.36,1.38),.18,2.60,m.steel,f,vertices=16,rad=.02)
    # A low circular working platform, three nested mast cylinders, lattice boom.
    joint('CranePlatform',closed=(0,.50,.78),opened=(-3.70,-1.80,.32),start=14,end=48)
    cyl('Circular crane deck',(0,0,.12),1.62,.24,m.panel,'CranePlatform',vertices=32,rad=.03)
    cyl('Crane deck rim',(0,0,.25),1.66,.10,m.edge,'CranePlatform',vertices=32,rad=.02)
    for k in range(12):
        t=math.pi*.2+k*math.pi*1.35/11
        beam('Platform rail post',(1.52*math.cos(t),1.52*math.sin(t),.26),(1.52*math.cos(t),1.52*math.sin(t),.81),.035,m.steel,'CranePlatform')
        if k:
            u=math.pi*.2+(k-1)*math.pi*1.35/11
            beam('Platform hand rail',(1.52*math.cos(u),1.52*math.sin(u),.81),(1.52*math.cos(t),1.52*math.sin(t),.81),.036,m.edge,'CranePlatform')
    joint('TowerSleeve','CranePlatform',closed=(0,0,.38),opened=(0,0,.35),start=25,end=50)
    cyl('Pedestal socket',(0,0,.48),.79,.98,m.armor,'TowerSleeve',vertices=24,rad=.035)
    for j in range(2):
        n=f'Mast_{j}';parent='TowerSleeve' if j==0 else 'Mast_0'
        joint(n,parent,closed=(0,0,.065),opened=(0,0,1.10),start=42+j*8,end=66+j*8)
        cyl('Nested hydraulic pedestal',(0,0,.5),.66-j*.10,1.14,m.yellow,n,vertices=24,rad=.025)
        cyl('Pedestal locking ring',(0,0,1.0),.71-j*.10,.13,m.edge,n,vertices=24,rad=.018)
    joint('CraneHead','Mast_1',closed=(0,0,.28),opened=(0,0,1.11),start=53,end=76)
    cyl('Slewing bearing',(0,0,.12),.66,.25,m.edge,'CraneHead',vertices=24,rad=.025)
    box('Crane counterweight',(.18,.0,.37),(.9,.9,.5),m.panel,'CraneHead',.07)
    joint('BoomYaw','CraneHead',closed=(0,0,.25),opened=(0,0,.50),
          rotation=(0,0,math.pi/2),turn=(0,0,REST_YAW),start=62,end=89)
    joint('BoomHinge','BoomYaw',closed=(-.34,0,.12),rotation=(0,0,0),turn=(0,REST_PITCH,0),start=68,end=90)
    for yy in (-.31,.31):
        for zz in (-.18,.30):
            beam('Lattice chord',(.10,yy,zz),(-3.55,yy,zz),.065,m.yellow,'BoomHinge')
        for k in range(7):
            x=-k*.51
            beam('Lattice diagonal',(x,yy,-.18),(x-.51,yy,.30),.034,m.yellow,'BoomHinge')
            beam('Lattice vertical',(x,yy,-.18),(x,yy,.30),.036,m.yellow,'BoomHinge')
    joint('BoomExtension','BoomHinge',closed=(-1.25,0,.10),opened=(-REST_EXTENSION,0,.10),start=74,end=90)
    for yy in (-.22,.22):
        beam('Sliding boom chord',(1.50,yy,0),(-1.68,yy,0),.055,m.yellow,'BoomExtension')
        for k in range(7):
            beam('Sliding boom diagonal',(1.50-k*.45,yy,-.11),(1.05-k*.45,yy,.11),.03,m.yellow,'BoomExtension')
    cyl('Hoist sheave',(-1.45,0,.09),.18,.36,m.steel,'BoomExtension','Y',16,0)
    joint('Hook','BoomExtension',closed=(-1.45,0,0))
    # Open apron rails and a few functional props; no perimeter wall.
    for side in (-1,1):
        for seg in range(3):
            n=f'LoadingRail_{side}_{seg}'
            joint(n,closed=(side*.62,.7,1.1+seg*.08),opened=(HALL_X+side*.97,-5.48+seg*1.29,.43),start=20+seg*3,end=52+seg*3)
            box('Recessed apron rail',(0,0,0),(.15,1.43,.14),m.steel,n,.02)
            box('Machined rail crown',(0,0,.08),(.065,1.43,.025),m.edge,n,0)
    for i in range(4):
        n=f'YardBarrel_{i}'
        joint(n,closed=(0,.8,1.4),opened=(5.82-(i%2)*.64,-4.55-(i//2)*.64,.38),start=38,end=68)
        cyl('Maintenance drum',(0,0,.38),.26,.76,m.panel,n,vertices=16,rad=.015)
        for zz in (.13,.63):cyl('Drum strengthening band',(0,0,zz),.275,.07,m.edge,n,vertices=16,rad=0)
    return {'layout':'ground-level barrel hall on right, low crane on left, open rail apron and rear cooling fins',
            'hallCentre':[HALL_X,HALL_Y], 'hallRoofHeight':SPRING+RISE,
            'roofPetals':16,'plinthHeight':.40,'craneBase':[-3.70,-1.80,4.60]}


def connect_roof_hinges(a):
    """Keep the approved endpoint; derive a connected two-fold reverse rig."""
    from mathutils import Matrix,Vector
    def shift(group,offset):
        for obj in a.parts.get(group,[]):
            transform=obj.matrix_world.copy()
            for v in obj.data.vertices:v.co=transform@v.co+Vector(offset)
            obj.matrix_world=Matrix.Identity(4);obj.data.update()
    def parent(name,p):
        a.rig[name]['parent']=p;a.nodes[name].parent=a.nodes[p]
    for bay in range(4):
        yc=-1.29+bay*1.76
        for side in (-1,1):
            wall=f'HallWall_{side}_{bay}';sled=f'HallSled_{side}_{bay}'
            # Ground sled travels first; wall and its attached roof then unfold.
            a.joint(sled,closed=(-side*1.25,-.35+bay*.85,1.10+(side+1)*.06),
                    opened=(HALL_X+side*3.03,yc,.37),start=16,end=43)
            parent(wall,sled);shift(wall,(0,0,1.25))
            a.rig[wall].update(closed=(0,0,0),opened=(0,0,0),start=40,end=64)
            for stage in range(4):
                n=f'HallGuide_{side}_{bay}_{stage}'
                a.joint(n,closed=(0,-.35+bay*.85,.50),opened=((HALL_X+side*3.03)*stage/3,yc,.29),start=16,end=43)
                a.box('Telescopic hall floor guide',(0,0,0),(2.38,.14,.12),a.materials.steel,n,.015)
            outer,inner=(0,1) if side<0 else (3,2)
            edge=(HALL_X+side*3,yc,SPRING)
            corner=(HALL_X+side*RADIUS/math.sqrt(2),yc,SPRING+RISE/math.sqrt(2))
            for sec,pivot,par in [(outer,edge,wall),(inner,corner,f'VaultPetal_{bay}_{outer}')]:
                name=f'VaultPetal_{bay}_{sec}';data=a.rig[name];old=data['opened']
                shift(name,tuple(old[i]-pivot[i] for i in range(3)))
                base=(HALL_X+side*3.03,yc,.37) if sec==outer else edge
                local=tuple(pivot[i]-base[i] for i in range(3))
                parent(name,par)
                data.update(closed=local,opened=local,rotation=(0,math.pi,0),turn=(0,0,0),
                            start=56 if sec==outer else 67,end=78 if sec==outer else 90)
                a.cylinder('Continuous roof hinge',(0,0,0),.075,1.67,a.materials.steel,name,'Y',12,0)
                if bay==0:
                    arch=f'PortalArch_{sec}';arc=a.rig[arch];oldarc=arc['opened']
                    shift(arch,tuple(oldarc[i]-pivot[i] for i in range(3)))
                    parent(arch,name)
                    arc.update(closed=(0,0,0),opened=(0,0,0),rotation=(0,0,0),turn=(0,0,0))
                    # Triangular front infill folds behind its arch, independently
                    # of the steel collar, to fit the packed truck's width.
                    gable=f'GableLeaf_{sec}'
                    a.joint(gable,arch,closed=(0,-.85,0),rotation=(math.pi/2,0,0),
                            turn=(0,0,0),start=73,end=90)
                    a.parts[gable]=[]
                    for obj in list(a.parts[arch]):
                        if obj.name.startswith('Arched warehouse gable'):
                            a.parts[arch].remove(obj);a.parts[gable].append(obj)
                    shift(gable,(0,.85,0))

