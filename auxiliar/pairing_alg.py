#Definir variables equipos y jugadores
equipos = ["A", "B", "C"]
numJugadores = 18
if numJugadores%len(equipos)!=0:
    exit()
jugadoresPorEquipo = numJugadores//len(equipos)
jugadoresA = [i for i in range(1,jugadoresPorEquipo+1)]
jugadoresB = [i for i in range(jugadoresPorEquipo+1, 2*jugadoresPorEquipo+1)]
jugadoresC = [i for i in range(2*jugadoresPorEquipo+1, 3*jugadoresPorEquipo+1)]
emparejamientos = []
k=0
indiceC = 0
for i in range(len(jugadoresA)):
    indiceA = 0
    indiceB = i
    indiceC = 2*i%5 if i!=5 else 5
    for j in range(len(jugadoresA)):
        emparejamientos.append((jugadoresA[indiceA], jugadoresB[indiceB], jugadoresC[indiceC]))
        indiceA+=1
        indiceB+=1
        indiceC+=1
        if indiceB>=len(jugadoresB):
            indiceB=0
        if indiceC>=len(jugadoresC):
            indiceC=0
print(emparejamientos)


