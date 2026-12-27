# Formula2TikZGraph

<p align="center">
  <img src="logo.svg" alt="Formula2TikZGraph logo" width="160">
</p>

[English](README.md) | [简体中文](README.zh-CN.md) | **Español**

Un plugin de SiYuan que convierte una fórmula matemática de LaTeX en código TikZ completo para graficarla, listo para pasarlo a un plugin de renderizado o compilación de TikZ como [siyuan-embed-tikz](https://github.com/YuxinZhaozyx/siyuan-embed-tikz). No compila ni renderiza LaTeX por sí mismo.

## Uso

1. En el editor, escribe `/formtotikz` (o ejecuta **Formula to TikZ** desde la paleta de comandos).
2. Escribe una fórmula en la primera sección de fórmula, por ejemplo `x^2`, `\sqrt{x}`, `\sin(x)`, `\frac{1}{x}`, `x=1` o `(2,3)`. Usa **Add another** debajo de la última sección para añadir más secciones de fórmula (hasta 15); cada sección tiene su propio color de línea, estilo de trazo, grosor y opción para mostrar u ocultar su fórmula. Las secciones extra se pueden quitar con **Remove**, ocultar o mostrar con el botón del ojo, o reordenar arrastrando el tirador de seis puntos de la parte superior.
3. Ajusta las opciones globales que están arriba de las secciones de fórmula. El panel derecho se actualiza en vivo con un documento LaTeX completo desde `\documentclass` hasta `\end{document}` y una pequeña vista previa visual de la gráfica.
4. Usa **Copy** para copiar el código TikZ, o **Compile** para enviarlo directamente al plugin [siyuan-embed-tikz](https://github.com/YuxinZhaozyx/siyuan-embed-tikz) cuando esté instalado y activado.
5. El diálogo recuerda las últimas opciones globales y fórmulas usadas al volver a abrirlo.

### Opciones globales

* **Domain (X axis)** — valores mínimo y máximo que se muestran en el eje x.
* **Range (Y axis)** — valores mínimo y máximo que se muestran en el eje y. El espaciado de las marcas se calcula automáticamente para que intervalos muy grandes o muy pequeños no saturen los ejes.
* **Show axis numbers** — muestra u oculta las etiquetas numéricas de ambos ejes.
* **Show reference lines** — muestra u oculta la cuadrícula gris de referencia.
* **Line colors for dark mode** — activada por defecto; emite los colores invertidos para que los renderizadores TikZ en modo oscuro muestren correctamente todos los colores seleccionados.

### Opciones de cada fórmula

* **LaTeX formula** — la función de `x` que se va a graficar, una relación `x = f(y)` (incluidas líneas verticales como `x=1`), o un punto de coordenadas `(x, y)`.
* **Line color** — color de la curva de esa fórmula, seleccionable con el selector de color o escribiendo un valor hexadecimal.
* **Stroke style** — elige uno de los cuatro iconos de vista previa de línea: Normal (sólida), Dashed 70/30, Short dashes o Mixed dashes.
* **Line width** — aumenta o disminuye el grosor del trazo de esa fórmula en puntos.
* **Show formula** — muestra la fórmula formateada en la esquina superior izquierda con el mismo color que su curva. Las funciones se nombran automáticamente según su orden (`f(x)`, `f_1(x)`, `f_2(x)`, …), mientras que las entradas que no son funciones conservan el texto escrito por el usuario. Las etiquetas se organizan en columnas de cinco, de modo que quince fórmulas ocupan tres columnas.

### Fórmulas compatibles

El convertidor entiende funciones de `x`, relaciones de la forma `x = f(y)` y puntos de coordenadas:

* Operaciones: `+`, `-`, `*`, `/`, `^`, paréntesis y multiplicación implícita (`2x`, `2(x+1)`).
* Comandos LaTeX: `\frac`, `\sqrt`, `\sqrt[n]`, `\left`, `\right`, `\cdot`, `\times`, `\div`, `\pi`.
* Funciones: `\sin`, `\cos`, `\tan`, `\cot`, `\sec`, `\csc`, `\arcsin`, `\arccos`, `\arctan`, funciones hiperbólicas, `\ln` (natural), `\log` (base 10), `\log_b(x)` / `\log_{2}(x)` (base explícita), `\exp`, `|x|` / `abs(x)`, `floor(x)`, `ceil(x)`.
* Constantes: `\pi` y `e`.
* Asignaciones y no funciones: `y = x^2`, `f(x) = \sqrt{x}`, `x = f(y)` como `x=1` o `x=y`, y puntos como `(2,3)`. Las raíces impares y las potencias racionales con denominador impar grafican correctamente los valores negativos (por ejemplo `x^(1/3)` y `\sqrt[3]{x}`).

El documento generado usa solo TikZ estándar, `amsmath` y `amssymb`; las curvas se muestrean de forma adaptativa cerca de las discontinuidades y se separan en ellas, y la cuadrícula de referencia y los ejes se dibujan explícitamente.

## Desarrollo

* Clona el repositorio fuera de los espacios de trabajo de SiYuan e instala las dependencias con `pnpm install`.
* Para desarrollo en vivo, enlaza el repositorio en `{test workspace}/data/plugins/Formula2TikZGraph` y ejecuta `pnpm dev`.
* Ejecuta los tests con `pnpm test` y comprueba los tipos con `pnpm exec tsc --noEmit`.
* Ejecuta `pnpm build` para generar `package.zip`.
