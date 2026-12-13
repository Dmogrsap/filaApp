import { Component } from '@angular/core';
import Swal from 'sweetalert2';
import { SupabaseStorageService } from '../services/supabase-storage.service';
import { SongManagerService } from '../services/song-manager.service';
import { PositionConfig } from 'devextreme/animation/position';

type MediaCategory =
  | 'predicacion'
  | 'anuncios'
  | 'dominical'
  | 'fondos'
  | 'sin-categoria';
type MediaTypeFilter = 'all' | 'images' | 'documents';

@Component({
  selector: 'app-multimedia',
  templateUrl: './multimedia.component.html',
  styleUrls: ['./multimedia.component.css'],
})
export class MultimediaComponent {
  /* --- Variables --- */
  public uploading = false;
  public loading = false;
  public loadError = '';
  public images: any[] = [];
  public visibleFiles: any[] = [];
  public mediaTypeFilter: MediaTypeFilter = 'all';
  public categoryFilter: MediaCategory | 'all' = 'all';
  public uploadCategory: MediaCategory | '' = '';
  public readonly categories: { value: MediaCategory; label: string }[] = [
    { value: 'predicacion', label: 'Predicación' },
    { value: 'anuncios', label: 'Anuncios' },
    { value: 'dominical', label: 'Dominical' },
    { value: 'fondos', label: 'Fondos' },
    { value: 'sin-categoria', label: 'Sin categoría' },
  ];
  public imageToReplace: any = null;
  public selectedImage: any;
  public popupVisible = false;
  public musiciansPopupVisible = false;
  public loadIndicatorVisible = false;
  public datasourceSongs: any[] = [];
  public dataSourceMenusTab: any[] = [];
  public filteredSundaySongs: any[] = [];
  public filteredServidores: any[] = [];
  public filteredServidoresMusicos: any[] = [];
  selectedSong?: any;
  previewText: string = '';
  showOnlySunday: boolean = false;
    public songEditorPopupWidth = 700;
    public songEditorPopupHeight = 525;
    public songEditorPopupPosition: PositionConfig = {
      my: 'center',
      at: 'center',
      of: 'window',
    };
    private readonly onVisualViewportResize = () =>
      this.updateSongEditorPopupSize();

  /* --- Fin de variables --- */
  constructor(
    private supabaseStorage: SupabaseStorageService,
    private songService: SongManagerService,
  ) {}

  ngOnInit(): void {
    this.loadFiles();
    this.dataSourceMenusTab = [
      { Nombre: 'Add/ Edit Archivos Multimedia' },
      { Nombre: 'Add/ Edit Canciones' },
    ];

    this.updateSongEditorPopupSize();
    window.visualViewport?.addEventListener(
      'resize',
      this.onVisualViewportResize
    );

    this.songService.getSongs().subscribe((result: any[]) => {
      this.datasourceSongs = result.sort((a, b) =>
        a.Titulo.localeCompare(b.Titulo),
      );
      //console.log('datasourceSongs', this.datasourceSongs);
      this.filteredSundaySongs = this.datasourceSongs.filter(
        (song) => song.usaDomingo === true,
      );
      this.loadIndicatorVisible = false;

      //console.log('filteredSundaySongs', this.filteredSundaySongs);
    });
  }

  onSelectionChanged(
    selectedRowKeys: any,
    cellInfo: any,
    dropDownBoxComponent: any,
  ) {
    cellInfo.value = selectedRowKeys[0];
    if (selectedRowKeys.length > 0) {
      dropDownBoxComponent.close();
    }
  }

    getDisplayExpr(item: any) {
    if (!item) {
      return '';
    }
    return `$ ${item.Nombre}, `;
  }

  async onFileSelected(event: any) {
    const file: File | undefined = event.target.files?.[0];
    if (!file) return;

    if (!this.uploadCategory || this.uploadCategory === 'sin-categoria') {
      Swal.fire(
        'Selecciona una categoría',
        'Elige dónde guardar el archivo.',
        'warning',
      );
      event.target.value = '';
      return;
    }

    if (!this.isSupportedFile(file)) {
      Swal.fire(
        'Formato incorrecto',
        'Selecciona una imagen, un archivo PDF o una presentación PowerPoint (PPT/PPTX).',
        'warning',
      );
      event.target.value = '';
      return;
    }

    try {
      this.uploading = true;
      const uploadedFile = await this.supabaseStorage.uploadFile(
        file,
        `multimedia/${this.uploadCategory}`,
      );
      await this.loadFiles();
      if (this.loadError || !this.isFileListed(uploadedFile.path)) {
        Swal.fire(
          'Archivo guardado, pero no visible',
          this.getFileListError(uploadedFile.path),
          'warning',
        );
        return;
      }
      Swal.fire({
        icon: 'success',
        title: '¡Archivo subido!',
        text: 'El archivo se guardó exitosamente en Supabase.',
        timer: 1600,
        showConfirmButton: false,
      });
    } catch (err: any) {
      console.error('Error uploading image to Supabase', err);
      Swal.fire(
        'Error',
        err?.message || 'Fallo al subir imagen a Supabase',
        'error',
      );
    } finally {
      this.uploading = false;
      event.target.value = '';
    }
  }

  async loadFiles() {
    try {
      this.loading = true;
      this.loadError = '';
      const categoryFolders = this.categories.map(
        (category) => `multimedia/${category.value}`,
      );
      const [rootFiles, ...categoryFiles] = await Promise.all([
        this.supabaseStorage.listFiles('multimedia'),
        ...categoryFolders.map((folder) =>
          this.supabaseStorage.listFilesRecursively(folder),
        ),
      ]);
      const files = [...rootFiles, ...categoryFiles.flat()];
      this.images = files.map((file) => ({
        ...file,
        category: this.getCategoryFromPath(file.path),
      }));
      this.updateVisibleFiles();
    } catch (err) {
      console.error('Error listing files from Supabase', err);
      this.loadError =
        err instanceof Error
          ? err.message
          : 'Error desconocido al listar archivos.';
    } finally {
      this.loading = false;
    }
  }

  async onReplaceFileSelected(event: any) {
    const file: File | undefined = event.target.files?.[0];
    if (!file || !this.imageToReplace) return;

    if (!this.isSupportedFile(file)) {
      Swal.fire(
        'Formato incorrecto',
        'Selecciona una imagen, un archivo PDF o una presentación PowerPoint (PPT/PPTX).',
        'warning',
      );
      event.target.value = '';
      return;
    }

    try {
      this.uploading = true;
      const replacedFile = await this.supabaseStorage.replaceFile(
        this.imageToReplace.path,
        file,
        this.getFolderForCategory(this.imageToReplace.category),
      );
      this.imageToReplace = null;
      await this.loadFiles();
      if (this.loadError || !this.isFileListed(replacedFile.path)) {
        Swal.fire(
          'Archivo actualizado, pero no visible',
          this.getFileListError(replacedFile.path),
          'warning',
        );
        return;
      }
      Swal.fire({
        icon: 'success',
        title: '¡Archivo reemplazado!',
        text: 'El archivo ha sido actualizado en Supabase con éxito.',
        timer: 1600,
        showConfirmButton: false,
      });
    } catch (err: any) {
      console.error('Error al reemplazar imagen', err);
      Swal.fire(
        'Error',
        err?.message || 'No se pudo reemplazar la imagen',
        'error',
      );
    } finally {
      this.uploading = false;
      event.target.value = '';
    }
  }

  onPreview(image: any) {
    if (!this.isImage(image)) return;
    this.selectedImage = image;
    this.popupVisible = true;
  }

  setMediaTypeFilter(filter: MediaTypeFilter): void {
    this.mediaTypeFilter = filter;
    this.updateVisibleFiles();
  }

  private updateVisibleFiles(): void {
    this.visibleFiles = this.images.filter((file) => {
      const matchesType =
        this.mediaTypeFilter === 'all' ||
        (this.mediaTypeFilter === 'images' && this.isImage(file)) ||
        (this.mediaTypeFilter === 'documents' && !this.isImage(file));
      const matchesCategory =
        this.categoryFilter === 'all' || file.category === this.categoryFilter;
      return matchesType && matchesCategory;
    });
  }

  onUploadCategoryChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.uploadCategory = this.isMediaCategory(value) ? value : '';
  }

  onCategoryFilterChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.categoryFilter =
      value === 'all' || this.isMediaCategory(value) ? value : 'all';
    this.updateVisibleFiles();
  }

  private isMediaCategory(value: string): value is MediaCategory {
    return this.categories.some((category) => category.value === value);
  }

  getCategoryLabel(category: string | undefined): string {
    return (
      this.categories.find((option) => option.value === category)?.label ||
      'Sin categoría'
    );
  }

    updateSongEditorPopupSize(): void {
    const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight;

    if (viewportWidth <= 768) {
      this.songEditorPopupWidth = Math.round(viewportWidth * 0.92);
      this.songEditorPopupHeight = Math.round(viewportHeight * 0.82);
      this.songEditorPopupPosition = {
        my: 'top',
        at: 'top',
        of: 'window',
        offset: { x: 0, y: 8 },
      };
      return;
    }

    this.songEditorPopupWidth = 700;
    this.songEditorPopupHeight = 525;
    this.songEditorPopupPosition = {
      my: 'center',
      at: 'center',
      of: 'window',
    };
  }

  private getCategoryFromPath(path: string): MediaCategory {
    const pathCategory = path.split('/')[1];
    return pathCategory && this.isMediaCategory(pathCategory)
      ? pathCategory
      : 'sin-categoria';
  }

  private getFolderForCategory(category: MediaCategory): string {
    return category === 'sin-categoria'
      ? 'multimedia'
      : `multimedia/${category}`;
  }

  private isFileListed(path: string): boolean {
    return this.images.some((file) => file.path === path);
  }

  private getFileListError(path: string): string {
    return (
      this.loadError ||
      `Supabase Storage no devolvió "${path}" al listar. Verifica el bucket, la ruta y la política SELECT de storage.objects.`
    );
  }

  isSupportedFile(file: File): boolean {
    if (file.type.startsWith('image/')) return true;

    const extension = file.name.split('.').pop()?.toLowerCase();
    return ['pdf', 'ppt', 'pptx'].includes(extension || '');
  }

  isImage(file: any): boolean {
    if (!file) return false;
    if (file.contentType?.startsWith('image/')) return true;

    const filename = file.name || file.path || '';
    return /\.(avif|bmp|gif|jpe?g|png|svg|webp)$/i.test(filename);
  }

  getFileExtension(file: any): string {
    const filename = file?.name || file?.path || '';
    const extension = filename.split('.').pop();
    return extension && extension !== filename
      ? extension.toUpperCase()
      : 'FILE';
  }

  openReplaceDialog(image: any, fileInput: HTMLInputElement) {
    this.imageToReplace = image;
    fileInput.click();
  }

  async onDownload(image: any) {
    if (!image?.url) return;

    try {
      const response = await fetch(image.url);
      if (!response.ok) {
        throw new Error(`No se pudo descargar la imagen (${response.status})`);
      }

      const blob = await response.blob();
      const originalName = image.name || 'imagen';
      const dotIndex = originalName.lastIndexOf('.');
      const nameWithoutExtension =
        dotIndex > 0 ? originalName.substring(0, dotIndex) : originalName;
      const mimeExtensions: Record<string, string> = {
        'image/avif': 'avif',
        'image/bmp': 'bmp',
        'image/gif': 'gif',
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/svg+xml': 'svg',
        'image/webp': 'webp',
        'application/pdf': 'pdf',
        'application/vnd.ms-powerpoint': 'ppt',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation':
          'pptx',
      };
      const extension =
        (dotIndex > 0
          ? originalName.substring(dotIndex + 1).toLowerCase()
          : '') ||
        mimeExtensions[blob.type] ||
        'jpg';
      const downloadName = `${nameWithoutExtension}.${extension}`;
      const mimeTypes: Record<string, string> = {
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        pdf: 'application/pdf',
        ppt: 'application/vnd.ms-powerpoint',
        pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      };
      const mimeType =
        mimeTypes[extension] || blob.type || 'application/octet-stream';

      const savePicker = (window as any).showSaveFilePicker;
      if (typeof savePicker === 'function') {
        try {
          const handle = await savePicker({
            suggestedName: downloadName,
            types: [
              {
                description: `Archivo ${extension.toUpperCase()}`,
                accept: {
                  [mimeType]: [`.${extension}`],
                },
              },
            ],
          });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          return;
        } catch (err: any) {
          if (err?.name === 'AbortError') return;
          throw err;
        }
      }

      const result = await Swal.fire({
        title: 'Nombre de descarga',
        input: 'text',
        inputValue: downloadName,
        showCancelButton: true,
        confirmButtonText: 'Descargar',
        cancelButtonText: 'Cancelar',
        inputValidator: (value) =>
          !value.trim() ? 'Ingresa un nombre válido' : undefined,
      });
      if (!result.isConfirmed) return;

      const chosenName = result.value.trim();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = chosenName.toLowerCase().endsWith(`.${extension}`)
        ? chosenName
        : `${chosenName}.${extension}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err: any) {
      console.error('Download error', err);
      Swal.fire(
        'Error',
        err?.message || 'No se pudo descargar la imagen',
        'error',
      );
    }
  }

  async onDelete(image: any) {
    if (!image?.path) return;

    const result = await Swal.fire({
      title: '¿Eliminar archivo?',
      text: `Se eliminará permanentemente "${image.name || 'el archivo'}" de Supabase.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
    });

    if (!result.isConfirmed) return;

    try {
      this.loading = true;
      await this.supabaseStorage.deleteFile(image.path);
      await this.loadFiles();
      Swal.fire({
        icon: 'success',
        title: 'Archivo eliminado',
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err) {
      console.error('Delete error', err);
      Swal.fire('Error', 'No se pudo eliminar la imagen de Supabase', 'error');
    } finally {
      this.loading = false;
    }
  }

  onSavingSongs(e: any) {
    const change = e.changes?.[0];
    if (!change) {
      return;
    }

    const cleanData = { ...(change.data || {}) };
    Object.keys(cleanData).forEach((key) => {
      if (/^__.*__$/.test(key)) {
        delete cleanData[key];
      }
    });

    const id = typeof change.key === 'string' ? change.key : change.key?.id;
    let savePromise: Promise<unknown>;
    let successMessage: string;

    if (change.type === 'insert') {
      savePromise = this.songService.addSongs(cleanData);
      successMessage = 'Canción agregada correctamente.';
    } else if (change.type === 'update') {
      if (!id) {
        throw new Error('La canción no tiene un identificador válido.');
      }
      savePromise = this.songService.updateSongs(id, cleanData);
      successMessage = 'Canción actualizada correctamente.';
    } else if (change.type === 'remove') {
      if (!id) {
        throw new Error('La canción no tiene un identificador válido.');
      }
      savePromise = this.songService.deleteSongs(id);
      successMessage = 'Canción eliminada correctamente.';
    } else {
      throw new Error(`Tipo de cambio de canción no soportado: ${change.type}`);
    }

    e.cancel = true;
    e.promise = savePromise
      .then(() => {
        e.component.cancelEditData();
        return Swal.fire({
          icon: 'success',
          title: 'Guardado',
          text: successMessage,
        });
      })
      .catch((error: unknown) => {
        console.error('Error al guardar la canción en Firestore:', error);
        const message = error instanceof Error ? ` ${error.message}` : '';
        return Swal.fire({
          icon: 'error',
          title: 'No se pudo guardar',
          text: `Verifica tu conexión e inténtalo de nuevo.${message}`,
        });
      });
  }

  onRowClick(e: any) {
    this.selectedSong = e.data;
    this.previewText = `Título: ${e.data.Titulo}\n \nAcordes: \n\n ${e.data.Acordes}\n \nLetra: \n\n ${e.data.Letra}`;
  }

  downloadSongPdf() {
    if (!this.selectedSong) {
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      Swal.fire({
        icon: 'error',
        title: 'No se pudo abrir la impresión',
        text: 'Permite las ventanas emergentes e inténtalo de nuevo.',
      });
      return;
    }

    const document = printWindow.document;
    document.title = this.selectedSong.Titulo || 'Canción';
    document.body.innerHTML = '';

    const style = document.createElement('style');
    style.textContent = `
      @page { margin: 18mm; }
      body { color: #111; font-family: Arial, sans-serif; }
      h1 { font-size: 22px; margin: 0 0 20px; }
      h2 { font-size: 16px; margin: 18px 0 8px; }
      pre {
        font-family: Arial, sans-serif;
        font-size: 12pt;
        line-height: 1.5;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        margin: 0;
      }
    `;
    document.head.appendChild(style);

    const title = document.createElement('h1');
    title.textContent = this.selectedSong.Titulo || 'Canción';
    document.body.appendChild(title);

    [
      { heading: 'Acordes', content: this.selectedSong.Acordes },
      { heading: 'Letra', content: this.selectedSong.Letra },
    ].forEach(({ heading, content }) => {
      const sectionHeading = document.createElement('h2');
      sectionHeading.textContent = heading;
      document.body.appendChild(sectionHeading);

      const sectionContent = document.createElement('pre');
      sectionContent.textContent = content || '';
      document.body.appendChild(sectionContent);
    });

    printWindow.onafterprint = () => printWindow.close();
    printWindow.focus();
    printWindow.print();
  }

  onSelect(e: any) {
    this.selectedSong = e.selectedRowsData[0];
    this.previewText = '';
  }

  get previewTitulo() {
    return this.selectedSong ? this.selectedSong.Titulo : '';
  }
  get previewAcordes() {
    return this.selectedSong ? this.selectedSong.Acordes : '';
  }
  get previewLetra() {
    return this.selectedSong ? this.selectedSong.Letra : '';
  }

  onExporting(e: any) {}
}
