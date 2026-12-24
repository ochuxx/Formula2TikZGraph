# Formula2TikZGraph

<p align="center">
  <img src="logo.svg" alt="Formula2TikZGraph logo" width="160">
</p>

[English](README.md) | [简体中文](README.zh-CN.md) | **Español**

Un plugin de SiYuan que convierte una fórmula matemática de LaTeX en código TikZ completo para graficarla, listo para pasarlo a un plugin de renderizado o compilación de TikZ como [siyuan-embed-tikz](https://github.com/YuxinZhaozyx/siyuan-embed-tikz). No compila ni renderiza LaTeX por sí mismo.

## Uso

1. En el editor, escribe `/formtotikz` (o ejecuta **Formula to TikZ** desde la paleta de comandos).
2. Escribe una fórmula en la primera sección de fórmula, por ejemplo `x^2`, `\sqrt{x}`, `\sin(x)` o `\frac{1}{x}`. Usa **Add another** debajo de la última sección para añadir más secciones de fórmula (hasta 5); cada sección tiene su propio color de línea y opción para mostrar u ocultar su fórmula. Las secciones extra se pueden quitar con **Remove**.
3. Ajusta las opciones globales que están arriba de las secciones de fórmula. El panel derecho se actualiza en vivo con un documento LaTeX completo desde `\documentclass` hasta `\end{document}` y una pequeña vista previa visual de la gráfica.
4. Usa **Copy** para copiar el código TikZ en un plugin que compile TikZ.
5. El diálogo recuerda las últimas opciones globales y fórmulas usadas al volver a abrirlo.

### Opciones globales

* **Domain (X axis)** — valores mínimo y máximo que se muestran en el eje x.
* **Range (Y axis)** — valores mínimo y máximo que se muestran en el eje y. El espaciado de las marcas se calcula automáticamente para que intervalos muy grandes o muy pequeños no saturen los ejes.
* **Show axis numbers** — muestra u oculta las etiquetas numéricas de ambos ejes.
* **Show reference lines** — muestra u oculta la cuadrícula gris de referencia.
* **Line colors for dark mode** — activada por defecto; emite los colores invertidos para que los renderizadores TikZ en modo oscuro muestren correctamente todos los colores seleccionados.

### Opciones de cada fórmula

* **LaTeX formula** — la función de `x` que se va a graficar.
* **Line color** — color de la curva de esa fórmula.
* **Stroke style** — elige uno de los cuatro iconos de vista previa de línea: Normal (sólida), Dashed 70/30, Short dashes o Mixed dashes.
* **Show formula** — muestra la fórmula formateada en la esquina superior izquierda con el mismo color que su curva. Cuando hay varias fórmulas activas, sus etiquetas se apilan verticalmente como una lista; una expresión simple como `3` se muestra como `f(x) = 3`.

### Fórmulas compatibles

El convertidor entiende una única función de `x`:

* Operaciones: `+`, `-`, `*`, `/`, `^`, paréntesis y multiplicación implícita (`2x`, `2(x+1)`).
* Comandos LaTeX: `\frac`, `\sqrt`, `\sqrt[n]`, `\left`, `\right`, `\cdot`, `\times`, `\div`, `\pi`.
* Funciones: `\sin`, `\cos`, `\tan`, `\cot`, `\sec`, `\csc`, `\arcsin`, `\arccos`, `\arctan`, funciones hiperbólicas, `\ln` (natural), `\log` (base 10), `\log_b(x)` / `\log_{2}(x)` (base explícita), `\exp`, `|x|` / `abs(x)`, `floor(x)`, `ceil(x)`.
* Constantes: `\pi` y `e`.
* Asignación opcional: `y = x^2`, `f(x) = \sqrt{x}`; el lado izquierdo se conserva en la etiqueta mostrada. No se admiten otras ecuaciones, ecuaciones implícitas ni otras variables.

El documento generado usa solo TikZ estándar, `amsmath` y `amssymb`; las curvas se muestrean y se separan en las discontinuidades, y la cuadrícula de referencia y los ejes se dibujan explícitamente.

## Desarrollo

* Clona el repositorio fuera de los espacios de trabajo de SiYuan e instala las dependencias con `pnpm install`.
* Para desarrollo en vivo, enlaza el repositorio en `{test workspace}/data/plugins/Formula2TikZGraph` y ejecuta `pnpm dev`.
* Ejecuta los tests con `pnpm test` y comprueba los tipos con `pnpm exec tsc --noEmit`.
* Ejecuta `pnpm build` para generar `package.zip`.
