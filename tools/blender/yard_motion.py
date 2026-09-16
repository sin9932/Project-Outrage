"""Weighted rigid-joint deployment: stage overlap, braking and restrained settling.

Authoring remains 90 frames / 3 seconds; gameplay compresses it to 0.8 seconds.
No mesh scaling and no runtime/renderer authority over the mechanical state.
"""
import math

def minimum_jerk(t):
    return t*t*t*(10+t*(-15+6*t))

def fraction(t, profile):
    t=max(0.,min(1.,t))
    if profile=='glide':return minimum_jerk(t)
    # Reach most of the travel early and reserve a long tail for hydraulic braking.
    u=1-(1-t)**(1.65 if profile=='hydraulic' else 1.45)
    v=minimum_jerk(u)
    if profile=='settle' and t>.58:
        s=(t-.58)/.42
        v+=.012*math.sin(math.pi*s)**2
    return v
