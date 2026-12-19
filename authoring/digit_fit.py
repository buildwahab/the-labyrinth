"""Hand-fit controls for the original Blender armature, distances in mm.

Adapted from Humanoit's MIT-licensed fingerProportions in
https://github.com/azakhary/humanoit/blob/main/src/extremities/finger-shape.js
Source blob 3af3e9651c2259362141f80dd9c0b62d953ec5be
Copyright (c) 2026 Avetis Zakharyan and Humanoit contributors
See ../vendor/humanoit/LICENSE. No Humanoit character data used.
"""
# Joint offsets in mm along each digit. Thumb has only one intervening joint.
OFFSETS = {'Index':(.43,-.17), 'Middle':(.65,.29), 'Ring':(.37,.1),
           'Little':(-.25,-.14), 'Thumb':(.31,0)}

def proportions(spans, first, last=0):
    # Move the rest pivots before lofting skin so the nail bed and weights
    # inherit the new shape and the overall reach stays unchanged.
    shift = (first,-first) if len(spans)==2 else (first,last-first,-last)
    scale = 1.
    for length, change in zip(spans, shift):
        if change:
            scale = min(scale, length*(.30 if change<0 else .45)/abs(change))
    return tuple(a+scale*b for a,b in zip(spans,shift))

def fit(digits):
    result=[]
    for name,x,y,widths,spans,angle,roll,nail in digits:
        lengths=proportions(spans,*OFFSETS[name])
        assert min(lengths)>0 and abs(sum(spans)-sum(lengths))<1e-6
        result.append((name,x,y,widths,lengths,angle,roll,nail))
    return result
