import { TestTreeWire } from '../test-tree.models';

/**
 * The `java21-junit` test tree of the HU-8.3-T6 spec (Taiga description), verbatim, in wire format.
 * The mock server serves this exact body for the `tree-ok` challenge (see `test-tree.contract.spec.ts`).
 */
export const TEST_TREE_OK_FIXTURE: TestTreeWire = {
  profile: 'java21-junit',
  classes: [
    {
      name: 'ar.edu.utn.dijkstra.BasicDijkstraTest',
      methods: [
        'testCaminoDirectoDosNodos',
        'testGrafoLineaSimple',
        'testGrafoVacio',
        'testNodoAislado',
        'testPesoCero',
        'testPesosIguales',
      ],
    },
    {
      name: 'ar.edu.utn.dijkstra.ComplexGraphTest',
      methods: [
        'testGrafoConCiclosPonderados',
        'testGrafoDesconexoInfinito',
        'testGrafoDensoCompleto',
      ],
    },
    {
      name: 'ar.edu.utn.dijkstra.StressPerformanceTest',
      methods: ['testGrafoDeMilNodos', 'testGrafoDeDiezMilAristas'],
    },
    {
      name: 'ar.edu.utn.dijkstra.util.GraphBuilderTest$Fixtures',
      methods: ['buildsEmptyGraph'],
    },
  ],
};
