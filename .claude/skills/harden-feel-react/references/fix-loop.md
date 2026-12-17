# Arreglar un hueco F<n> (uno por vez, secuencial desde main)

1. **Dónde va.**
   - Lo que decide QUÉ se genera o cómo se mide, y vale para cualquier generador, va en `packages/feel-core/src/gen/`: modelo, aceptación, mocks, puerta de fidelidad. Lo prueba `test/gen.test.js`, que comprueba que no nombra frameworks.
   - Lo que es de React va en `packages/feel-react/src/scaffold/`.
   - El validador va en `packages/feel-core/src/lib/validate-app.js`: un `CHK-*` cuando el diseño puede evitarlo.
   - Si el hueco está también en feel-expo, se arregla en los dos.
2. **Algo que lo reproduzca.**
   - Una sonda que lo ejerza (nueva o ampliada, con su `make-*.mjs`), o un test barato en el paquete.
   - En `test/probes.test.js`: la comprobación de lo emitido que lo evita (`EMITTED`), o el tipo de TODO esperado.
3. **El arreglo**, con su test. Si cambia lo emitido para `store`, regenera el golden (`UPDATE_GOLDEN=1`) y revisa su diff como código. Se commitea junto con el cambio que lo causa.
4. **El sabotaje.** Rompe el arreglo conservando la forma (devolver la línea vieja): tiene que caer EXACTAMENTE su test. Sin sabotaje medido, el arreglo no está hecho.
5. **Las redes.**
   - `npm test` de los paquetes tocados en Windows: es la referencia de lo que depende del sistema.
   - Después, `npm run nets -- run --group all --max-parallel 8`: las 8 redes en Linux, en unos 6 minutos.
6. **Commit**: `fix(<paquetes>): … (F<n>)`, en español. Marca el F en `PLAN-FEEL-REACT.md` con la sonda o corrida que lo destapó y la prueba que lo mide.
