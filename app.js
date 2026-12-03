import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, collection, addDoc, getDocs, deleteDoc, doc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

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
let usuarioActual = null;
let emojiActual = '';
let libroSeleccionadoParaAnadir = null;

// --- FUNCIONES DE LOS BUSCADORES ---
window.toggleBotonLimpiar = (inputId, btnId) => {
    const input = document.getElementById(inputId);
    const btn = document.getElementById(btnId);
    if (input.value.length > 0) {
        btn.style.display = 'block';
    } else {
        btn.style.display = 'none';
    }
};

window.limpiarBuscador = (inputId, btnId) => {
    const input = document.getElementById(inputId);
    input.value = '';
    input.focus();
    document.getElementById(btnId).style.display = 'none';
    // Si estamos en la biblioteca local, refrescamos la lista al borrar
    if (inputId === 'buscador-local') {
        filtrarBiblioteca();
    }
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
};

const usuarioGuardado = localStorage.getItem('usuarioBiblioteca');
const emojiGuardado = localStorage.getItem('emojiBiblioteca');
if (usuarioGuardado && emojiGuardado) { seleccionarUsuario(usuarioGuardado, emojiGuardado); }

async function iniciarApp() {
    if(usuarioActual) {
        const todosLosLibros = await cargarLibrosDeNube();
        librosGuardados = todosLosLibros.filter(libro => libro.usuario === usuarioActual);
        renderizarBiblioteca();
    } else { setTimeout(iniciarApp, 500); }
}

// --- NAVEGACIÓN Y ESCÁNER ---
window.cambiarPestana = (idSeccion) => {
    document.querySelectorAll('.seccion').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(idSeccion).classList.add('active');
    event.target.classList.add('active');

    if(idSeccion === 'buscar-internet') { iniciarEscaner(); } 
    else { if(html5QrCode && html5QrCode.isScanning) { html5QrCode.stop(); } }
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
    toggleBotonLimpiar('buscador-api', 'limpiar-api'); // Aseguramos que la X se vea si hay texto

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
    if(!document.getElementById('buscar-internet').classList.contains('active')) {
        document.querySelectorAll('.seccion').forEach(s => s.classList.remove('active'));
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.getElementById('buscar-internet').classList.add('active');
        document.querySelectorAll('.tab-btn')[1].classList.add('active');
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
        
        const yaLoTengo = librosGuardados.some(l => l.titulo === titulo && l.autor === autor);

        const div = document.createElement('div');
        div.className = 'libro';
        
        let botonHTML = '';
        if (esBusquedaExterna) {
            if (yaLoTengo) {
                botonHTML = `<span style="color:#27AE60; font-weight:500; font-size:14px; margin-left:10px;">✅ En tu lista</span>`;
            } else {
                const datosLibro = encodeURIComponent(JSON.stringify({ titulo, autor, portada, descripcion, notaMedia, numVotos }));
                botonHTML = `<button class="btn-accion btn-anadir" onclick="event.stopPropagation(); pedirNotaYGuardar('${datosLibro}')" title="Añadir a mi biblioteca">➕</button>`;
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

        div.onclick = function() { abrirModalBusqueda(titulo, autor, portada, descripcion, notaMedia, numVotos); };

        div.innerHTML = `
            <img src="${portada}" class="portada" alt="Portada" onerror="this.src='https://via.placeholder.com/60x90?text=Error'">
            <div class="info-libro">
                <strong>${titulo}</strong>
                ${autorHTML}
                ${puntuacionHTML}
            </div>
            ${botonHTML}
        `;
        contenedor.appendChild(div);
    });
}

// --- GUARDAR LIBRO ---
window.pedirNotaYGuardar = async (datosCodificados) => {
    const libro = JSON.parse(decodeURIComponent(datosCodificados));
    const nota = prompt(`Vas a añadir: "${libro.titulo}"\n¿Qué puntuación le das del 0 al 10?`);
    
    if (nota !== null && nota >= 0 && nota <= 10) {
        const nuevoLibro = {
            usuario: usuarioActual,
            titulo: libro.titulo,
            autor: libro.autor,
            portada: libro.portada,
            descripcion: libro.descripcion,
            nota: parseFloat(nota),
            fecha: new Date().toLocaleDateString('es-ES'),
            notaMediaGoogle: libro.notaMedia || null,
            votosGoogle: libro.numVotos || 0
        };
        
        const guardado = await guardarLibroEnNube(nuevoLibro);
        
        if (guardado) {
            alert(`¡"${libro.titulo}" añadido a la biblioteca de ${usuarioActual}!`);
            buscarEnGoogleBooks(); 
            iniciarApp(); 
        }
    }
};

// --- RENDERIZAR MI BIBLIOTECA ---
function renderizarBiblioteca() {
    const contenedor = document.getElementById('lista-libros');
    contenedor.innerHTML = '';
    
    if (librosGuardados.length === 0) {
        contenedor.innerHTML = `<p style="text-align:center; color:#888; padding: 30px;">La biblioteca de ${usuarioActual} está vacía.</p>`;
        return;
    }

    librosGuardados.forEach(libro => {
        const div = document.createElement('div');
        div.className = 'libro';
        const fechaMostrar = libro.fecha ? `Añadido el: ${libro.fecha}` : 'Fecha desconocida';
        
        div.onclick = function() { abrirModalBiblioteca(libro); };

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

    const filtrados = librosGuardados.filter(l => {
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
        div.onclick = function() { abrirModalBiblioteca(libro); };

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
    document.getElementById('modal-fecha').innerText = libro.fecha || 'Desconocida';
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
    document.getElementById('btn-buscar-biblioteca').style.display = 'none'; 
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
    
    libroSeleccionadoParaAnadir = { titulo, autor, portada, descripcion, notaMedia, numVotos };

    document.getElementById('modal-libro').style.display = 'flex';
};

window.anadirDesdeModal = () => {
    if(libroSeleccionadoParaAnadir) {
        document.getElementById('modal-libro').style.display = 'none';
        const datosLibro = encodeURIComponent(JSON.stringify(libroSeleccionadoParaAnadir));
        pedirNotaYGuardar(datosLibro);
        libroSeleccionadoParaAnadir = null;
    }
};

window.cerrarModal = (event) => {
    if (event.target.id === 'modal-libro') { document.getElementById('modal-libro').style.display = 'none'; }
};

window.cerrarModalDirecto = () => {
    document.getElementById('modal-libro').style.display = 'none';
};
