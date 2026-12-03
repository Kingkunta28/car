<?php

declare(strict_types=1);

namespace Mambo\Http;

use PDO;

final class Router
{
    /** @var list<array{string, string, callable}> */
    private array $routes = [];

    public function get(string $path, callable $handler): void { $this->add('GET', $path, $handler); }
    public function post(string $path, callable $handler): void { $this->add('POST', $path, $handler); }
    public function patch(string $path, callable $handler): void { $this->add('PATCH', $path, $handler); }
    public function delete(string $path, callable $handler): void { $this->add('DELETE', $path, $handler); }

    private function add(string $method, string $path, callable $handler): void
    {
        $pattern = preg_replace_callback('/\{([A-Za-z_][A-Za-z0-9_]*)\}/', static fn ($m) => '(?P<' . $m[1] . '>[^/]+)', rtrim($path, '/') ?: '/');
        $this->routes[] = [$method, '#^' . $pattern . '/?$#', $handler];
    }

    public function dispatch(Request $request, PDO $db): Response
    {
        $pathMatched = false;
        foreach ($this->routes as [$method, $pattern, $handler]) {
            if (!preg_match($pattern, $request->path, $matches)) {
                continue;
            }
            $pathMatched = true;
            if ($method !== $request->method) {
                continue;
            }
            $params = array_filter($matches, 'is_string', ARRAY_FILTER_USE_KEY);
            return $handler($request, $db, $params);
        }
        if ($pathMatched) {
            throw new ApiException('method_not_allowed', 'Method not allowed.', 405);
        }
        throw new ApiException('not_found', 'The requested resource was not found.', 404);
    }
}

