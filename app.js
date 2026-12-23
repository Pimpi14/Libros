import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, collection, addDoc, getDocs, deleteDoc, doc, updateDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyBhaBXR7pcnFLjBhDCLo7l-UJBgpLpuq2c",
    authDomain: "mibiblioteca-a498f.firebaseapp.com",
    projectId: "mibiblioteca-a498f",
    storageBucket: "mibiblioteca-a498f.firebasestorage.app",
    messagingSenderId: "216774132702",
    appId: "1:216774132702:web:eadb98c198cfef3ecfd34f"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const librosRef = collection(db, "libros");

const API_KEY = 'AIzaSyBEsOJ17TtiS3VvnEsFYKhGVduUeqjBAwU';

let html5QrCode;
let librosGuardados = [];
let pendientesGuardados = [];
let usuarioActual = null;
let emojiActual = '';
let libroSeleccionadoParaAnadir = null;
let libroPendienteSeleccionado = null;
let modoOrden = localStorage.getItem('modoOrdenBiblioteca') || 'reciente'; // 'reciente', 'anio', 'autor', 'puntuacion'

// --- FUNCIONES DE LOS BUSCADORES ---
window.toggleBotonLimpiar = (inputId, btnId) => {
    const input = document.getElementById(inputId);
    const btn = document.getElementById(btnId);
    btn.style.display = input.value.length > 0 ? 'block' : 'none';
};

window.limpiarBuscador = (inputId, btnId) => {
    const input = document.getElementById(inputId);
    input.value = '';
    input.focus();
    document.getElementById(btnId).style.display = 'none';
    if (inputId === 'buscador-local') { filtrarBiblioteca(); }
    if (inputId === 'buscador-pendientes') { filtrarPendientes(); }
};

// --- FUNCIONES DE FIREBASE ---
async function guardarLibroEnNube(nuevoLibro) {
    try { await addDoc(librosRef, nuevoLibro); return true; }
    catch (e) { console.error(e); alert("Error al guardar: " + e.message); return false; }
}

async function cargarLibrosDeNube() {
    try {
        const querySnapshot = await getDocs(librosRef);
        const libros = [];
        querySnapshot.forEach((doc) => { libros.push({ id: doc.id, ...doc.data() }); });
        return libros;
    } catch (e) { console.error(e); return []; }
}

async function borrarLibroDeNube(id) {
    try { await deleteDoc(doc(db, "libros", id)); return true; }
    catch (e) { console.error(e); return false; }
}

async function actualizarLibroEnNube(id, datos) {
    try {
        const libroRef = doc(db, "libros", id);
        await updateDoc(libroRef, datos);
        return true;
    } catch (e) { console.error(e); return false; }
}

// --- LÓGICA DE USUARIOS ---
window.seleccionarUsuario = (nombre, emoji) => {
    usuarioActual = nombre;
    emojiActual = emoji;
    localStorage.setItem('usuarioBiblioteca', nombre);
    localStorage.setItem('emojiBiblioteca', emoji);
    document.getElementById('pantalla-usuarios').style.display = 'none';
    document.getElementById('app-principal').style.display = 'block';
    document.getElementById('nombre-usuario-actual').innerHTML = `${emoji} Espacio de ${usuarioActual}`;
    iniciarApp();
};

window.cerrarSesion = () => {
    usuarioActual = null;
    emojiActual = '';
    localStorage.removeItem('usuarioBiblioteca');
    localStorage.removeItem('emojiBiblioteca');
    document.getElementById('app-principal').style.display = 'none';
    document.getElementById('pantalla-usuarios').style.display = 'flex';
    document.getElementById('lista-libros').innerHTML = '';
    document.getElementById('lista-pendientes').innerHTML = '';
};

const usuarioGuardado = localStorage.getItem('usuarioBiblioteca');
const emojiGuardado = localStorage.getItem('emojiBiblioteca');
if (usuarioGuardado && emojiGuardado) { seleccionarUsuario(usuarioGuardado, emojiGuardado); }

async function iniciarApp() {
    if (usuarioActual) {
        const todosLosLibros = await cargarLibrosDeNube();
        const misLibros = todosLosLibros.filter(libro => libro.usuario === usuarioActual);

        librosGuardados = misLibros.filter(libro => libro.nota > 0);
        pendientesGuardados = misLibros.filter(libro => libro.nota === 0);

        crearSelectorOrdenSiNoExiste();
        renderizarBiblioteca();
        renderizarPendientes();
    } else {
        setTimeout(iniciarApp, 500);
    }
}

// --- CREAR SELECTOR DE ORDEN DINÁMICAMENTE ---
function crearSelectorOrdenSiNoExiste() {
    if (document.getElementById('selector-orden-biblioteca')) return;
    const contenedorLista = document.getElementById('lista-libros');
    if (!contenedorLista || !contenedorLista.parentNode) return;

    const div = document.createElement('div');
    div.style.margin = '10px 0';
    div.style.display = 'flex';
    div.style.alignItems = 'center';
    div.style.gap = '8px';
    div.innerHTML = `
        <label for="selector-orden-biblioteca" style="font-size: 14px; color: #555;">Ordenar por:</label>
        <select id="selector-orden-biblioteca" onchange="window.cambiarOrdenBiblioteca(this.value)" style="padding: 6px; border-radius: 4px; border: 1px solid #ccc;">
            <option value="reciente">📖 Último leído primero</option>
            <option value="anio">📅 Por año</option>
            <option value="autor">✍️ Por autor (A-Z)</option>
            <option value="puntuacion">⭐ Por puntuación (mayor a menor)</option>
        </select>
    `;
    contenedorLista.parentNode.insertBefore(div, contenedorLista);
    document.getElementById('selector-orden-biblioteca').value = modoOrden;
}

window.cambiarOrdenBiblioteca = (nuevoModo) => {
    modoOrden = nuevoModo;
    localStorage.setItem('modoOrdenBiblioteca', nuevoModo);
    renderizarBiblioteca();
};

// --- NAVEGACIÓN Y ESCÁNER ---
window.cambiarPestana = (idSeccion) => {
    document.querySelectorAll('.seccion').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(idSeccion).classList.add('active');
    event.target.classList.add('active');

    if (idSeccion === 'buscar-internet') { iniciarEscaner(); }
    else { if (html5QrCode && html5QrCode.isScanning) { html5QrCode.stop(); } }
};

function iniciarEscaner() {
    if (html5QrCode && html5QrCode.isScanning) return;
    html5QrCode = new Html5Qrcode("reader");
    html5QrCode.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 150 } },
        (textoDecodificado) => {
            html5QrCode.stop();
            document.getElementById('estado').innerText = "Buscando por ISBN...";
            buscarPorISBN(textoDecodificado);
        }
    ).catch(err => { document.getElementById('estado').innerText = "Error de cámara: " + err; });
}

async function buscarPorISBN(isbn) {
    const contenedor = document.getElementById('resultados-api');
    contenedor.innerHTML = '<p class="loading">Buscando ISBN...</p>';
    document.getElementById('estado').innerText = "";

    try {
        const url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}&key=${API_KEY}&country=ES&langRestrict=es`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Error HTTP: ${res.status}`);
        const datos = await res.json();

        if (datos.totalItems === 0) {
            contenedor.innerHTML = '<p class="error-msg">ISBN no encontrado en Google Books (o no está en castellano).</p>';
            setTimeout(() => { document.getElementById('estado').innerText = "Apunta la cámara al código..."; iniciarEscaner(); }, 2000);
            return;
        }

        const librosEnEspanol = datos.items.filter(item => item.volumeInfo.language === 'es');
        if (librosEnEspanol.length === 0) {
            contenedor.innerHTML = '<p class="error-msg">ISBN no encontrado en castellano.</p>';
            setTimeout(() => { document.getElementById('estado').innerText = "Apunta la cámara al código..."; iniciarEscaner(); }, 2000);
            return;
        }

        mostrarResultados([librosEnEspanol[0]], 'resultados-api', true);
        document.getElementById('estado').innerText = "¡Encontrado! Pincha sobre él para verlo.";
    } catch (e) {
        console.error(e);
        contenedor.innerHTML = `<p class="error-msg">Error al buscar: ${e.message}</p>`;
        setTimeout(() => { document.getElementById('estado').innerText = "Apunta la cámara al código..."; iniciarEscaner(); }, 3000);
    }
}

// --- BÚSQUEDA EN INTERNET ---
window.buscarEnGoogleBooks = async (busquedaAuto = null) => {
    const query = busquedaAuto ? busquedaAuto : document.getElementById('buscador-api').value.trim();
    const contenedor = document.getElementById('resultados-api');

    if (!query) { alert("Escribe un título o autor para buscar."); return; }
    if (busquedaAuto) { document.getElementById('buscador-api').value = busquedaAuto; }
    toggleBotonLimpiar('buscador-api', 'limpiar-api');

    contenedor.innerHTML = '<p class="loading">Buscando en internet (solo castellano)...</p>';
    document.getElementById('estado').innerText = "";

    try {
        let todosLosItems = [];

        const url1 = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=20&startIndex=0&key=${API_KEY}&country=ES&langRestrict=es`;
        const res1 = await fetch(url1);
        if (res1.ok) {
            const datos1 = await res1.json();
            if (datos1.items) todosLosItems = todosLosItems.concat(datos1.items);
        }

        if (todosLosItems.length > 0) {
            const url2 = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=20&startIndex=20&key=${API_KEY}&country=ES&langRestrict=es`;
            const res2 = await fetch(url2);
            if (res2.ok) {
                const datos2 = await res2.json();
                if (datos2.items) todosLosItems = todosLosItems.concat(datos2.items);
            }
        }

        const itemsEnEspanol = todosLosItems.filter(item => item.volumeInfo.language === 'es');

        if (itemsEnEspanol.length === 0) {
            contenedor.innerHTML = '<p class="error-msg">No se encontraron resultados en castellano.</p>';
            return;
        }

        mostrarResultados(itemsEnEspanol, 'resultados-api', true);
    } catch (e) {
        console.error(e);
        contenedor.innerHTML = `<p class="error-msg">Error al conectar: ${e.message}. Revisa tu conexión.</p>`;
    }
};

window.buscarPorAutor = (autor) => {
    if (!document.getElementById('buscar-internet').classList.contains('active')) {
        document.querySelectorAll('.seccion').forEach(s => s.classList.remove('active'));
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.getElementById('buscar-internet').classList.add('active');
        document.querySelectorAll('.tab-btn')[2].classList.add('active');
    }
    buscarEnGoogleBooks(autor);
};

function mostrarResultados(items, contenedorId, esBusquedaExterna = false) {
    const contenedor = document.getElementById(contenedorId);
    contenedor.innerHTML = '';

    items.forEach(item => {
        const info = item.volumeInfo;
        const titulo = info.title || "Sin título";
        const autor = info.authors ? info.authors.join(', ') : "Desconocido";
        const portada = info.imageLinks ? info.imageLinks.thumbnail : 'https://via.placeholder.com/60x90?text=Libro';
        const descripcion = info.description || "No hay sinopsis disponible para este libro.";

        const notaMedia = info.averageRating || null;
        const numVotos = info.ratingsCount || 0;

        const yaLeido = librosGuardados.some(l => l.titulo === titulo && l.autor === autor);
        const yaPendiente = pendientesGuardados.some(l => l.titulo === titulo && l.autor === autor);

        const div = document.createElement('div');
        div.className = 'libro';

        let botonesHTML = '';
        if (esBusquedaExterna) {
            if (yaLeido) {
                botonesHTML = `<span style="color:#27AE60; font-weight:500; font-size:14px; margin-left:10px;">✅ Leído</span>`;
            } else if (yaPendiente) {
                botonesHTML = `<span style="color:#F39C12; font-weight:500; font-size:14px; margin-left:10px;">⏳ Pendiente</span>`;
            } else {
                const datosLibro = encodeURIComponent(JSON.stringify({ titulo, autor, portada, descripcion, notaMedia, numVotos }));
                botonesHTML = `
                    <button class="btn-accion btn-pendiente" onclick="event.stopPropagation(); añadirAPendientes('${datosLibro}')" title="Añadir a pendientes">⏳</button>
                    <button class="btn-accion btn-anadir" onclick="event.stopPropagation(); pedirNotaYGuardar('${datosLibro}')" title="Añadir a leídos">➕</button>
                `;
            }
        }

        let autorHTML = `<small>${autor}</small>`;
        if (autor !== "Desconocido") {
            autorHTML = `<small>Autor: <span class="autor-link" onclick="event.stopPropagation(); buscarPorAutor('${autor.replace(/'/g, "\\'")}')">${autor}</span></small>`;
        }

        let puntuacionHTML = '';
        if (notaMedia !== null) {
            puntuacionHTML = `<div style="font-size: 13px; color: #D4AF37; margin-top: 4px;">⭐ ${notaMedia.toFixed(1)} / 5 <span style="color: #888; font-size: 11px;">(${numVotos} votos)</span></div>`;
        }

        div.onclick = function () { abrirModalBusqueda(titulo, autor, portada, descripcion, notaMedia, numVotos); };

        div.innerHTML = `
            <img src="${portada}" class="portada" alt="Portada" onerror="this.src='https://via.placeholder.com/60x90?text=Error'">
            <div class="info-libro">
                <strong>${titulo}</strong>
                ${autorHTML}
                ${puntuacionHTML}
            </div>
            ${botonesHTML}
        `;
        contenedor.appendChild(div);
    });
}

// --- FUNCIÓN AUXILIAR: PEDIR NOTA + MES/AÑO ---
function pedirNotaYFecha(titulo) {
    const nota = prompt(`Vas a añadir: "${titulo}"\n¿Qué puntuación le das del 0 al 10?`);
    if (nota === null) return null;
    if (isNaN(nota) || nota <= 0 || nota > 10) {
        alert("La nota debe ser un número entre 1 y 10.");
        return null;
    }

    const ahora = new Date();
    const mesDef = ahora.getMonth() + 1;
    const anioDef = ahora.getFullYear();

    const mes = prompt(`¿En qué MES lo leíste? (1-12)`, mesDef);
    if (mes === null) return null;
    const anio = prompt(`¿En qué AÑO lo leíste?`, anioDef);
    if (anio === null) return null;

    const mesNum = parseInt(mes, 10);
    const anioNum = parseInt(anio, 10);
    if (isNaN(mesNum) || mesNum < 1 || mesNum > 12 || isNaN(anioNum)) {
        alert("Fecha inválida. El mes debe ser 1-12 y el año un número.");
        return null;
    }

    return { nota: parseFloat(nota), mes: mesNum, anio: anioNum };
}

// --- GUARDAR LIBRO (LEÍDO) ---
window.pedirNotaYGuardar = async (datosCodificados) => {
    const libro = JSON.parse(decodeURIComponent(datosCodificados));
    const datos = pedirNotaYFecha(libro.titulo);
    if (!datos) return;

    const nuevoLibro = {
        usuario: usuarioActual,
        titulo: libro.titulo,
        autor: libro.autor,
        portada: libro.portada,
        descripcion: libro.descripcion,
        nota: datos.nota,
        mes: datos.mes,
        anio: datos.anio,
        timestamp: Date.now(),
        fecha: new Date().toLocaleDateString('es-ES'),
        notaMediaGoogle: libro.notaMedia || null,
        votosGoogle: libro.numVotos || 0
    };

    const guardado = await guardarLibroEnNube(nuevoLibro);
    if (guardado) {
        alert(`¡"${libro.titulo}" añadido a tus leídos!`);
        buscarEnGoogleBooks();
        iniciarApp();
    }
};

// --- GUARDAR LIBRO (PENDIENTE) ---
window.añadirAPendientes = async (datosCodificados) => {
    const libro = JSON.parse(decodeURIComponent(datosCodificados));

    const nuevoLibro = {
        usuario: usuarioActual,
        titulo: libro.titulo,
        autor: libro.autor,
        portada: libro.portada,
        descripcion: libro.descripcion,
        nota: 0,
        timestamp: Date.now(),
        fecha: new Date().toLocaleDateString('es-ES'),
        notaMediaGoogle: libro.notaMedia || null,
        votosGoogle: libro.numVotos || 0
    };

    const guardado = await guardarLibroEnNube(nuevoLibro);
    if (guardado) {
        alert(`¡"${libro.titulo}" añadido a pendientes!`);
        buscarEnGoogleBooks();
        iniciarApp();
    }
};

// --- ORDENAR LEÍDOS SEGÚN EL MODO ELEGIDO ---
function ordenarLeidos(lista) {
    return [...lista].sort((a, b) => {
        if (modoOrden === 'puntuacion') {
            // De mayor a menor puntuación
            if ((b.nota || 0) !== (a.nota || 0)) return (b.nota || 0) - (a.nota || 0);
            // Si empatan en nota, el más reciente primero
            const anioA = a.anio || 0, anioB = b.anio || 0;
            const mesA = a.mes || 0, mesB = b.mes || 0;
            if (anioB !== anioA) return anioB - anioA;
            if (mesB !== mesA) return mesB - mesA;
            return (b.timestamp || 0) - (a.timestamp || 0);
        }

        if (modoOrden === 'autor') {
            const autorA = (a.autor || '').toLowerCase();
            const autorB = (b.autor || '').toLowerCase();
            if (autorA < autorB) return -1;
            if (autorA > autorB) return 1;
            // Si mismo autor, ordenar por fecha descendente
            const anioA = a.anio || 0, anioB = b.anio || 0;
            const mesA = a.mes || 0, mesB = b.mes || 0;
            if (anioB !== anioA) return anioB - anioA;
            return mesB - mesA;
        }

        if (modoOrden === 'anio') {
            // Por año de lectura descendente, luego mes descendente
            const anioA = a.anio || 0, anioB = b.anio || 0;
            const mesA = a.mes || 0, mesB = b.mes || 0;
            if (anioB !== anioA) return anioB - anioA;
            if (mesB !== mesA) return mesB - mesA;
            return (b.timestamp || 0) - (a.timestamp || 0);
        }

        // Por defecto: 'reciente' (último leído primero según fecha de lectura)
        const anioA = a.anio || 0, anioB = b.anio || 0;
        const mesA = a.mes || 0, mesB = b.mes || 0;
        if (anioB !== anioA) return anioB - anioA;
        if (mesB !== mesA) return mesB - mesA;
        return (b.timestamp || 0) - (a.timestamp || 0);
    });
}

// --- RENDERIZAR MI BIBLIOTECA (LEÍDOS) ---
function renderizarBiblioteca() {
    const contenedor = document.getElementById('lista-libros');
    contenedor.innerHTML = '';

    if (librosGuardados.length === 0) {
        contenedor.innerHTML = `<p style="text-align:center; color:#888; padding: 30px;">La biblioteca de ${usuarioActual} está vacía.</p>`;
        return;
    }

    const ordenados = ordenarLeidos(librosGuardados);

    ordenados.forEach(libro => {
        const div = document.createElement('div');
        div.className = 'libro';
        const fechaMostrar = libro.fecha ? `Añadido el: ${libro.fecha}` : 'Fecha desconocida';
        const lecturaMostrar = (libro.mes && libro.anio) ? `Leído: ${libro.mes}/${libro.anio}` : '';

        div.onclick = function () { abrirModalBiblioteca(libro); };

        let autorHTML = `<small>${libro.autor}</small>`;
        if (libro.autor && libro.autor !== "Desconocido") {
            autorHTML = `<small>Autor: <span class="autor-link" onclick="event.stopPropagation(); buscarPorAutor('${libro.autor.replace(/'/g, "\\'")}')">${libro.autor}</span></small>`;
        }

        div.innerHTML = `
            <img src="${libro.portada}" class="portada" alt="Portada" onerror="this.src='https://via.placeholder.com/60x90?text=Error'">
            <div class="info-libro">
                <strong>${libro.titulo}</strong>
                ${autorHTML}
                <span style="font-weight: 500; color: var(--color-primario);">Tu nota: ${libro.nota}/10</span>
                ${lecturaMostrar ? `<span class="fecha">📖 ${lecturaMostrar}</span>` : ''}
                <span class="fecha">📅 ${fechaMostrar}</span>
            </div>
            <button class="btn-accion btn-borrar" onclick="event.stopPropagation(); borrarLibro('${libro.id}')" title="Eliminar libro">🗑️</button>
        `;
        contenedor.appendChild(div);
    });
}

window.filtrarBiblioteca = () => {
    const texto = document.getElementById('buscador-local').value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const contenedor = document.getElementById('lista-libros');
    contenedor.innerHTML = '';

    const filtrados = ordenarLeidos(librosGuardados).filter(l => {
        let t = l.titulo ? l.titulo.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") : "";
        let a = l.autor ? l.autor.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") : "";
        return t.includes(texto) || a.includes(texto);
    });

    if (filtrados.length === 0) {
        contenedor.innerHTML = '<p style="text-align:center; color:#888; padding: 30px;">No tienes ese libro en tu biblioteca.</p>';
        return;
    }

    filtrados.forEach(libro => {
        const div = document.createElement('div');
        div.className = 'libro';
        const fechaMostrar = libro.fecha ? `Añadido el: ${libro.fecha}` : 'Fecha desconocida';
        const lecturaMostrar = (libro.mes && libro.anio) ? `Leído: ${libro.mes}/${libro.anio}` : '';
        div.onclick = function () { abrirModalBiblioteca(libro); };

        let autorHTML = `<small>${libro.autor}</small>`;
        if (libro.autor && libro.autor !== "Desconocido") {
            autorHTML = `<small>Autor: <span class="autor-link" onclick="event.stopPropagation(); buscarPorAutor('${libro.autor.replace(/'/g, "\\'")}')">${libro.autor}</span></small>`;
        }

        div.innerHTML = `
            <img src="${libro.portada}" class="portada" alt="Portada" onerror="this.src='https://via.placeholder.com/60x90?text=Error'">
            <div class="info-libro">
                <strong>${libro.titulo}</strong>
                ${autorHTML}
                <span style="font-weight: 500; color: var(--color-primario);">Tu nota: ${libro.nota}/10</span>
                ${lecturaMostrar ? `<span class="fecha">📖 ${lecturaMostrar}</span>` : ''}
                <span class="fecha">📅 ${fechaMostrar}</span>
            </div>
            <button class="btn-accion btn-borrar" onclick="event.stopPropagation(); borrarLibro('${libro.id}')" title="Eliminar libro">🗑️</button>
        `;
        contenedor.appendChild(div);
    });
};

// --- RENDERIZAR PENDIENTES ---
function renderizarPendientes() {
    const contenedor = document.getElementById('lista-pendientes');
    contenedor.innerHTML = '';

    if (pendientesGuardados.length === 0) {
        contenedor.innerHTML = `<p style="text-align:center; color:#888; padding: 30px;">No tienes libros pendientes.</p>`;
        return;
    }

    pendientesGuardados.forEach(libro => {
        const div = document.createElement('div');
        div.className = 'libro';
        const fechaMostrar = libro.fecha ? `Añadido el: ${libro.fecha}` : 'Fecha desconocida';

        div.onclick = function () { abrirModalPendiente(libro); };

        let autorHTML = `<small>${libro.autor}</small>`;
        if (libro.autor && libro.autor !== "Desconocido") {
            autorHTML = `<small>Autor: <span class="autor-link" onclick="event.stopPropagation(); buscarPorAutor('${libro.autor.replace(/'/g, "\\'")}')">${libro.autor}</span></small>`;
        }

        div.innerHTML = `
            <img src="${libro.portada}" class="portada" alt="Portada" onerror="this.src='https://via.placeholder.com/60x90?text=Error'">
            <div class="info-libro">
                <strong>${libro.titulo}</strong>
                ${autorHTML}
                <span style="font-weight: 500; color: #F39C12;">⏳ Pendiente</span>
                <span class="fecha">📅 ${fechaMostrar}</span>
            </div>
            <button class="btn-accion btn-borrar" onclick="event.stopPropagation(); borrarLibro('${libro.id}')" title="Eliminar libro">🗑️</button>
        `;
        contenedor.appendChild(div);
    });
}

window.filtrarPendientes = () => {
    const texto = document.getElementById('buscador-pendientes').value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const contenedor = document.getElementById('lista-pendientes');
    contenedor.innerHTML = '';

    const filtrados = pendientesGuardados.filter(l => {
        let t = l.titulo ? l.titulo.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") : "";
        let a = l.autor ? l.autor.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") : "";
        return t.includes(texto) || a.includes(texto);
    });

    if (filtrados.length === 0) {
        contenedor.innerHTML = '<p style="text-align:center; color:#888; padding: 30px;">No tienes ese libro pendiente.</p>';
        return;
    }

    filtrados.forEach(libro => {
        const div = document.createElement('div');
        div.className = 'libro';
        const fechaMostrar = libro.fecha ? `Añadido el: ${libro.fecha}` : 'Fecha desconocida';
        div.onclick = function () { abrirModalPendiente(libro); };

        let autorHTML = `<small>${libro.autor}</small>`;
        if (libro.autor && libro.autor !== "Desconocido") {
            autorHTML = `<small>Autor: <span class="autor-link" onclick="event.stopPropagation(); buscarPorAutor('${libro.autor.replace(/'/g, "\\'")}')">${libro.autor}</span></small>`;
        }

        div.innerHTML = `
            <img src="${libro.portada}" class="portada" alt="Portada" onerror="this.src='https://via.placeholder.com/60x90?text=Error'">
            <div class="info-libro">
                <strong>${libro.titulo}</strong>
                ${autorHTML}
                <span style="font-weight: 500; color: #F39C12;">⏳ Pendiente</span>
                <span class="fecha">📅 ${fechaMostrar}</span>
            </div>
            <button class="btn-accion btn-borrar" onclick="event.stopPropagation(); borrarLibro('${libro.id}')" title="Eliminar libro">🗑️</button>
        `;
        contenedor.appendChild(div);
    });
};

window.borrarLibro = async (id) => {
    if (confirm("¿Seguro que quieres borrar este libro de tu biblioteca?")) {
        const borrado = await borrarLibroDeNube(id);
        if (borrado) { iniciarApp(); }
    }
};

// --- MODALES ---
window.abrirModalBiblioteca = (libro) => {
    document.getElementById('modal-portada').src = libro.portada || 'https://via.placeholder.com/140x210?text=Sin+Portada';
    document.getElementById('modal-titulo').innerText = libro.titulo;
    document.getElementById('modal-autor').innerText = libro.autor;
    document.getElementById('modal-fecha-container').style.display = 'block';
    let fechaTexto = libro.fecha || 'Desconocida';
    if (libro.mes && libro.anio) fechaTexto += ` · Leído: ${libro.mes}/${libro.anio}`;
    document.getElementById('modal-fecha').innerText = fechaTexto;
    document.getElementById('modal-nota').style.display = 'inline-block';
    document.getElementById('modal-nota').innerText = `Tu nota: ${libro.nota}/10`;

    const contenedorNotaGoogle = document.getElementById('modal-nota-google');
    if (libro.notaMediaGoogle) {
        contenedorNotaGoogle.style.display = 'block';
        contenedorNotaGoogle.innerText = `⭐ Nota de lectores (Google): ${libro.notaMediaGoogle.toFixed(1)}/5 (${libro.votosGoogle} votos)`;
    } else {
        contenedorNotaGoogle.style.display = 'none';
    }

    let desc = libro.descripcion;
    if (!desc || desc === "No hay sinopsis disponible para este libro.") {
        desc = "No hay sinopsis disponible para este libro.";
    }
    document.getElementById('modal-descripcion').innerText = desc;

    document.getElementById('btn-anadir-desde-modal').style.display = 'none';
    document.getElementById('btn-pendiente-desde-modal').style.display = 'none';
    document.getElementById('btn-mover-a-leidos').style.display = 'none';
    document.getElementById('btn-buscar-biblioteca').style.display = 'none';
    document.getElementById('modal-libro').style.display = 'flex';
};

window.abrirModalPendiente = (libro) => {
    document.getElementById('modal-portada').src = libro.portada || 'https://via.placeholder.com/140x210?text=Sin+Portada';
    document.getElementById('modal-titulo').innerText = libro.titulo;
    document.getElementById('modal-autor').innerText = libro.autor;
    document.getElementById('modal-fecha-container').style.display = 'block';
    document.getElementById('modal-fecha').innerText = libro.fecha || 'Desconocida';
    document.getElementById('modal-nota').style.display = 'none';

    const contenedorNotaGoogle = document.getElementById('modal-nota-google');
    if (libro.notaMediaGoogle) {
        contenedorNotaGoogle.style.display = 'block';
        contenedorNotaGoogle.innerText = `⭐ Nota de lectores (Google): ${libro.notaMediaGoogle.toFixed(1)}/5 (${libro.votosGoogle} votos)`;
    } else {
        contenedorNotaGoogle.style.display = 'none';
    }

    let desc = libro.descripcion;
    if (!desc || desc === "No hay sinopsis disponible para este libro.") {
        desc = "No hay sinopsis disponible para este libro.";
    }
    document.getElementById('modal-descripcion').innerText = desc;

    document.getElementById('btn-anadir-desde-modal').style.display = 'none';
    document.getElementById('btn-pendiente-desde-modal').style.display = 'none';
    document.getElementById('btn-buscar-biblioteca').style.display = 'none';
    document.getElementById('btn-mover-a-leidos').style.display = 'block';
    libroPendienteSeleccionado = libro;

    document.getElementById('modal-libro').style.display = 'flex';
};

window.abrirModalBusqueda = (titulo, autor, portada, descripcion, notaMedia, numVotos) => {
    document.getElementById('modal-portada').src = portada || 'https://via.placeholder.com/140x210?text=Sin+Portada';
    document.getElementById('modal-titulo').innerText = titulo;
    document.getElementById('modal-autor').innerText = autor;

    document.getElementById('modal-fecha-container').style.display = 'none';
    document.getElementById('modal-nota').style.display = 'none';

    const contenedorNotaGoogle = document.getElementById('modal-nota-google');
    if (notaMedia !== null && notaMedia !== undefined) {
        contenedorNotaGoogle.style.display = 'block';
        contenedorNotaGoogle.innerText = `⭐ Nota de lectores (Google): ${notaMedia.toFixed(1)}/5 (${numVotos} votos)`;
    } else {
        contenedorNotaGoogle.style.display = 'none';
    }

    document.getElementById('modal-descripcion').innerText = descripcion;

    const btnBiblioteca = document.getElementById('btn-buscar-biblioteca');
    const tituloCodificado = encodeURIComponent(titulo);
    const codigoSucursal = 'BPM/BP05';
    const urlBiblioteca = `https://gestiona3.madrid.org/biblio_publicas/cgi-bin/abnetopac?SUBC=${codigoSucursal}&ACC=DOSEARCH&xsqf02=${tituloCodificado}`;

    btnBiblioteca.href = urlBiblioteca;
    btnBiblioteca.style.display = 'block';

    document.getElementById('btn-anadir-desde-modal').style.display = 'block';
    document.getElementById('btn-pendiente-desde-modal').style.display = 'block';
    document.getElementById('btn-mover-a-leidos').style.display = 'none';

    libroSeleccionadoParaAnadir = { titulo, autor, portada, descripcion, notaMedia, numVotos };

    document.getElementById('modal-libro').style.display = 'flex';
};

window.anadirDesdeModal = () => {
    if (libroSeleccionadoParaAnadir) {
        document.getElementById('modal-libro').style.display = 'none';
        const datosLibro = encodeURIComponent(JSON.stringify(libroSeleccionadoParaAnadir));
        pedirNotaYGuardar(datosLibro);
        libroSeleccionadoParaAnadir = null;
    }
};

window.anadirPendienteDesdeModal = () => {
    if (libroSeleccionadoParaAnadir) {
        document.getElementById('modal-libro').style.display = 'none';
        const datosLibro = encodeURIComponent(JSON.stringify(libroSeleccionadoParaAnadir));
        añadirAPendientes(datosLibro);
        libroSeleccionadoParaAnadir = null;
    }
};

// --- PASAR PENDIENTE A LEÍDO (CON MES Y AÑO) ---
window.moverAPendienteALeido = async () => {
    if (libroPendienteSeleccionado) {
        const datos = pedirNotaYFecha(libroPendienteSeleccionado.titulo);
        if (!datos) return;

        const exito = await actualizarLibroEnNube(libroPendienteSeleccionado.id, {
            nota: datos.nota,
            mes: datos.mes,
            anio: datos.anio,
            timestamp: Date.now()
        });

        if (exito) {
            alert(`¡"${libroPendienteSeleccionado.titulo}" pasado a leídos con nota ${datos.nota}/10!`);
            document.getElementById('modal-libro').style.display = 'none';
            libroPendienteSeleccionado = null;
            iniciarApp();
        }
    }
};

window.cerrarModal = (event) => {
    if (event.target.id === 'modal-libro') { document.getElementById('modal-libro').style.display = 'none'; }
};

window.cerrarModalDirecto = () => {
    document.getElementById('modal-libro').style.display = 'none';
};
