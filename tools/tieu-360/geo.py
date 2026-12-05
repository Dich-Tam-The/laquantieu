import numpy as np
# photo -> (xs, tops, bots) manual edge measurements (original px)
M={
 'i1':([250,1100,2200],[717,694,668],[830,803,779]),
 'i2':([350,1250,2200],[686,667,632],[801,782,747]),
 'i6':([450,1350,2250],[703,700,675],[815,813,787]),
 'i7':([400,1250,2150],[683,676,655],[795,788,767]),
}
def edges(n):
    xs,t,b=M[n]; return np.polyfit(xs,t,2),np.polyfit(xs,b,2)
