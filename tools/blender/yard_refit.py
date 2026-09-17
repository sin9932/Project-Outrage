"""Reference-led yard refit: thick silver shell, deep portal, broad crane and practical lighting."""
import math
from mathutils import Matrix, Euler, Vector

def refit_yard(a):
    m=a.materials
    cyan=a.material('Light | cyan glazing',(.025,.58,.72),.12,.26)
    white=a.material('Light | work white',(.63,.77,.82),.06,.24)
    amber=a.material('Light | warm work lamp',(.8,.40,.08),.08,.28)
    for mat,strength in [(cyan,2.3),(white,2.0),(amber,2.1)]:
        p=mat.node_tree.nodes.get('Principled BSDF')
        p.inputs['Emission Color'].default_value=mat.diffuse_color
        p.inputs['Emission Strength'].default_value=strength
    opened={}
    def matrix(name):
        if name not in opened:
            r=a.rig[name]
            local=Matrix.Translation(Vector(r['opened'])) @ Euler(r['turn']).to_matrix().to_4x4()
            opened[name]=matrix(r['parent'])@local if r['parent'] else local
        return opened[name]
    def place(obj,group):
        obj.matrix_world=matrix(group).inverted()@obj.matrix_world
        return obj
    def box(name,loc,size,mat,group,rad=.03):
        return place(a.box(name,loc,size,mat,group,rad),group)
    def panel(name,points,y,depth,mat,group):
        verts=[(x,y,z) for x,z in points]+[(x,y+depth,z) for x,z in points]
        n=len(points);faces=[tuple(range(n)),tuple(reversed(range(n,n*2)))]
        faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
        return place(a.mesh(name,verts,faces,mat,group,.025),group)
    # Faceted cast front portal housing and split glazing fold with their
    # matching gable leaves. They preserve the connected roof mechanism.
    for side,sec in [(-1,1),(1,2)]:
        g=f'GableLeaf_{sec}'
        x0=2.65
        def mirror(points):return [(x0+side*x,z) for x,z in points]
        panel('Deep monitor cowl',mirror([(.018,3.27),(1.07,3.27),(1.55,4.58),(.018,4.67)]),-2.61,.23,m.edge,g)
        panel('Inset illuminated dispatch glass',mirror([(.045,3.45),(.88,3.45),(1.23,4.38),(.045,4.46)]),-2.67,.035,cyan,g)
        box('Door pier cast shoulder',(2.65+side*2.64,-2.28,2.88),(.63,.78,.72),m.armor,f'PortalPier_{side}',.08)
        box('Vertical portal work light',(2.65+side*2.62,-2.78,1.78),(.13,.05,1.05),white,f'PortalPier_{side}',.022)
    # Thick crown spine and four glazed inspection panels replace the thin
    # cage-like striping. Each half stays on its own hinged roof petal.
    for bay in range(4):
        y=-1.29+bay*1.76
        for side,sec in [(-1,1),(1,2)]:
            g=f'VaultPetal_{bay}_{sec}'
            box('Raised crown spine',(2.65+side*.27,y,6.12),(.52,1.73,.19),m.edge,g,.04)
            box('Skylight metal bezel',(2.65+side*.24,y,6.24),(.44,.77,.10),m.armor,g,.025)
            box('Light | crown glazing',(2.65+side*.24,y,6.302),(.33,.59,.035),cyan,g,.012)
    # Recessed slot lamps and repeated access doors give the side wall depth.
    for bay in range(4):
        y=-1.29+bay*1.76
        for side in (-1,1):
            g=f'HallWall_{side}_{bay}';x=2.65+side*3.03
            box('Armored wall door',(x+side*.21,y,1.50),(.11,1.12,1.71),m.panel,g,.04)
            box('Wall door hinge',(x+side*.29,y-.42,1.5),(.05,.12,1.6),m.edge,g,.015)
            box('Recessed wall luminaire',(x+side*.285,y,2.39),(.055,.87,.10),white,g,.016)
    # Wider crane pedestal and cast caps retain the same mechanical centre.
    for group,z,r in [('TowerSleeve',1.13,1.01),('Mast_0',2.23,.90),('Mast_1',3.33,.80)]:
        obj=a.cylinder('Heavy pedestal collar',(-3.7,-1.8,z),r,.18,m.edge,group,vertices=32,rad=.025)
        place(obj,group)
    for side in (-1,1):
        box('Crane cab identification',(-3.7+side*.74,-1.8,4.16),(.06,.82,.40),m.team,'CraneHead',.03)
        box('Crane task lamp',(-3.7+side*.45,-2.32,4.29),(.24,.07,.14),white,'CraneHead',.025)
    # Split apron slabs carry flush LEDs and safety paint, never luminous
    # outlines around every structural member.
    for side in (-1,1):
        for stage in range(3):
            x=side*(2.22+stage*1.78)
            g=f'Apron_{side}_{stage}_-1'
            box('Apron inset light channel',(x,-6.65,.31),(1.48,.16,.055),m.edge,g,.015)
            box('Light | apron guide',(x,-6.65,.35),(1.02,.065,.035),cyan,g,.008)
    for side in (-1,1):
        g=f'LoadingRail_{side}_0'
        box('Work apron raised caution edge',(2.65+side*1.32,-5.15,.44),(.18,2.35,.12),m.edge,g,.015)
        for j in range(6):
            box('Work apron safety dash',(2.65+side*1.32,-6.12+j*.38,.512),(.19,.21,.015),m.yellow,g,.002)
    for i,x in enumerate((-4.92,-2.32)):
        box('Fin coherent identification',(x,5.71,3.12),(1.16,.05,1.52),m.team,f'ThermalFin_{i}',.022)
        box('Fin inset warning light',(x,5.90,4.02),(.71,.035,.09),cyan,f'ThermalFin_{i}',.012)
        box('Cooling plant status lamp',(x,2.13,2.55),(.28,.05,.14),white,f'UtilityPlant_{i}',.018)
    return {'lighting':'cyan glazing, white portal task lights, amber equipment, recessed apron guides',
            'portal':'cast trapezoid housing and split luminous dispatch glazing',
            'roof':'deep silver shell and raised four-panel crown'}
