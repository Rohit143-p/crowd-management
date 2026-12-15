import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly showPassword = signal(false);
  readonly isSubmitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.minLength(3)]],
    password: ['', [Validators.required, Validators.minLength(3)]],
  });

  togglePasswordVisibility(): void {
    this.showPassword.update((visible) => !visible);
  }

  onSubmit(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.errorMessage.set(null);
    this.isSubmitting.set(true);

    const { email, password } = this.loginForm.getRawValue();
    this.authService
      .login({ email: email.trim(), password })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          void this.router.navigate(['/dashboard']);
        },
        error: (err: unknown) => {
          const message =
            err instanceof Error
              ? err.message
              : 'Authentication failed. Please verify your credentials.';
          this.errorMessage.set(message);
        },
      });
  }

  launchDemoMode(): void {
    this.errorMessage.set(null);
    const emailInput = this.loginForm.controls.email.value.trim();
    this.authService.enterDemoMode(emailInput || 'operator@kloudspot.demo');
    void this.router.navigate(['/dashboard']);
  }

  fillSeededCredentials(): void {
    this.errorMessage.set(null);
    this.loginForm.setValue({
      email: 'operator@kloudspot.com',
      password: 'password123',
    });
  }
}
