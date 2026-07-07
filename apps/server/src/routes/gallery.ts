import type { FastifyInstance } from 'fastify';
import { getGallery } from '../services/asset-service';
import { docSchema } from '../lib/openapi-schema';

export async function galleryRoutes(app: FastifyInstance): Promise<void> {
  app.get('/gallery', {
    schema: docSchema({ tags: ['Gallery'], summary: 'List all images grouped by character, location, and orphaned.' }),
  }, async () => {
    return getGallery();
  });
}
