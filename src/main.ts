import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from './app/app.component';
import { appConfig } from './app/app.config';

function startApplication(): void {
  bootstrapApplication(AppComponent, appConfig).catch((err: unknown) => {
    // eslint-disable-next-line no-console
    console.error(err);

    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.textContent =
      'No se pudo iniciar la aplicación. Revisá tu conexión e intentá de nuevo.';

    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Reintentar';
    retry.addEventListener('click', startApplication, { once: true });

    document.body.replaceChildren(message, retry);
  });
}

startApplication();
