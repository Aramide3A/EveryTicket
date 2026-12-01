import { CallHandler, ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import { mergeMap, type Observable } from 'rxjs';
import { invalidatePublic } from './public-cache.js';

export function affectedCaches(method: string, url: string): string[] {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return [];
  const path = url.split('?')[0].replace(/^\/api\/v1/, '');
  if (path === '/orders/quote') return [];
  if (path.startsWith('/admin/events') || path.startsWith('/organizer/events') || path.startsWith('/admin/categories') || path.startsWith('/admin/users')) return ['admin', 'organizer', 'public-events'];
  return ['admin', 'organizer'];
}

@Injectable()
export class CacheInvalidationInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const namespaces = affectedCaches(request.method, request.originalUrl || request.url || '');
    if (!namespaces.length) return next.handle();
    return next.handle().pipe(mergeMap(async (value: unknown) => {
      await Promise.all(namespaces.map(invalidatePublic));
      return value;
    }));
  }
}
